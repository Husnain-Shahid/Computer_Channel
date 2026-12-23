const express = require('express');
const { z } = require('zod');
const Order = require('../models/Order');
const Product = require('../models/Product');
const SaleEvent = require('../models/SaleEvent');
const OrderStatusHistory = require('../models/OrderStatusHistory');
const OrderCancellation = require('../models/OrderCancellation');
const StockMovement = require('../models/StockMovement');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  assertValidObjectId,
  objectIdString,
  shippingAddressSchema
} = require('../utils/validationSchemas');
const { executeOrderPlacement } = require('../utils/orderService');
const { clearSaleCache } = require('../utils/saleService');

const router = express.Router();

const createOrderSchema = z
  .object({
    shippingAddress: shippingAddressSchema,
    items: z
      .array(
        z
          .object({
            productId: objectIdString,
            quantity: z.number().int().min(1).max(100)
          })
          .strict()
      )
      .min(1)
      .optional()
  })
  .strict();

const cancelOrderSchema = z
  .object({
    reason: z.string().trim().min(2).max(300).optional()
  })
  .strict();

// POST /api/orders - Customer only (admins return 403)
router.post(
  '/',
  authenticate,
  authorize('customer'),
  validate(createOrderSchema),
  async (req, res, next) => {
    try {
      const order = await executeOrderPlacement({
        user: req.user,
        shippingAddress: req.body.shippingAddress,
        requestedItems: req.body.items
      });
      res.status(201).json({ order, notices: order.notices || [] });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/orders/my - Customer's own orders only
router.get('/my', authenticate, authorize('customer'), async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/:id - Customer (own only -> 404 otherwise) or Admin (any)
router.get('/:id', authenticate, authorize('customer', 'admin'), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Order');
    const query =
      req.user.role === 'admin'
        ? { _id: req.params.id }
        : { _id: req.params.id, user: req.user._id };

    const order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    return res.json({ order });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/orders/:id/cancel - Customer (own Pending only -> 404 if not theirs) or Admin
router.put(
  '/:id/cancel',
  authenticate,
  authorize('customer', 'admin'),
  validate(cancelOrderSchema),
  async (req, res, next) => {
    try {
      assertValidObjectId(req.params.id, 'Order');
      const isAdmin = req.user.role === 'admin';
      const query = isAdmin
        ? { _id: req.params.id }
        : { _id: req.params.id, user: req.user._id };

      const order = await Order.findOne(query);
      if (!order) {
        return res.status(404).json({ error: 'Order not found' });
      }

      if (!isAdmin && order.status !== 'Pending') {
        return res.status(400).json({ error: 'Only pending orders can be cancelled' });
      }
      if (isAdmin && ['Delivered', 'Cancelled'].includes(order.status)) {
        return res.status(400).json({ error: `Cannot cancel an order that is already ${order.status}` });
      }

      const previousStatus = order.status;
      order.status = 'Cancelled';
      await order.save();

      // Restore product stock and decrement sale soldCount atomically
      await Promise.all([
        ...order.items.map((item) =>
          Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } })
        ),
        ...order.items
          .filter((item) => item.saleEventId)
          .map((item) =>
            SaleEvent.updateOne(
              {
                _id: item.saleEventId,
                items: {
                  $elemMatch: {
                    product: item.product,
                    soldCount: { $gte: item.quantity }
                  }
                }
              },
              { $inc: { 'items.$.soldCount': -item.quantity } }
            )
          )
      ]);
      clearSaleCache();

      try {
        await StockMovement.insertMany(
          order.items.map((item) => ({
            productName: item.productName,
            type: 'IN',
            quantity: item.quantity,
            reference: `${order.orderNumber} (Cancelled)`
          }))
        );
        await OrderStatusHistory.create({
          orderId: order.orderNumber,
          previousStatus,
          newStatus: 'Cancelled',
          updatedBy: req.user.email
        });
        await OrderCancellation.create({
          orderId: order.orderNumber,
          reason: req.body.reason || (isAdmin ? 'Cancelled by administrator' : 'Cancelled by customer'),
          cancelledBy: req.user.email
        });
      } catch {
        // Non-blocking audit records
      }

      return res.json({ order });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
