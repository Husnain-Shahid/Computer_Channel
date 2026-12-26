const crypto = require('crypto');
const mongoose = require('mongoose');
const {webFilter,onlineMinimum} = require('./availability');
const Product = require('../models/Product');
const Offer = require('../models/Offer');
const SaleEvent = require('../models/SaleEvent');
const Order = require('../models/Order');
const Cart = require('../models/Cart');
const LowStockAlert = require('../models/LowStockAlert');
const StockMovement = require('../models/StockMovement');
const Notification = require('../models/Notification');
const AppError = require('./AppError');
const { supportsTransactions } = require('../config/db');
const { getSaleMap, clearSaleCache } = require('./saleService');

function computeDiscountedPrice(price, discountPercent) {
  const safeDiscount = Math.min(Math.max(Number(discountPercent) || 0, 0), 95);
  return Math.round(price * (1 - safeDiscount / 100) * 100) / 100;
}

async function getActiveOfferDetailsMap(productIds, session = null) {
  const now = new Date();
  const query = Offer.find({
    isActive: true,
    startDate: { $lte: now },
    endDate: { $gte: now }
  });
  if (session) query.session(session);
  const activeOffers = await query.lean();

  const map = new Map();
  for (const offer of activeOffers) {
    const appliesGlobally = !offer.applicableProducts || offer.applicableProducts.length === 0;
    for (const pid of productIds) {
      const pidStr = String(pid);
      const matchesProduct =
        appliesGlobally || offer.applicableProducts.some((p) => String(p) === pidStr);
      if (matchesProduct) {
        const current = map.get(pidStr);
        if (!current || offer.discountPercentage > current.discount) {
          map.set(pidStr, {
            discount: offer.discountPercentage,
            offerId: String(offer._id),
            title: offer.title,
            slug: offer.slug || ''
          });
        }
      }
    }
  }
  return map;
}

async function getActiveOfferDiscountMap(productIds, session = null) {
  const detailsMap = await getActiveOfferDetailsMap(productIds, session);
  const discountMap = new Map();
  for (const [pid, info] of detailsMap.entries()) {
    discountMap.set(pid, info.discount);
  }
  return discountMap;
}

async function executeOrderPlacement({ user, shippingAddress, requestedItems }) {
  // Normalize requested items or load from user's cart
  let rawItems = requestedItems;
  let clearCartAfterOrder = false;

  if (!rawItems || rawItems.length === 0) {
    const cart = await Cart.findOne({ user: user._id }).lean();
    if (!cart || !cart.items || cart.items.length === 0) {
      throw new AppError('Cart is empty', 400);
    }
    rawItems = cart.items.map((item) => ({
      productId: String(item.product),
      quantity: item.quantity
    }));
    clearCartAfterOrder = true;
  }

  // Merge duplicate productIds in one order request
  const qtyByProductId = new Map();
  for (const item of rawItems) {
    const pid = String(item.productId);
    qtyByProductId.set(pid, (qtyByProductId.get(pid) || 0) + Number(item.quantity));
  }

  const productIds = Array.from(qtyByProductId.keys());

  const runCore = async (session = null) => {
    const productsQuery = Product.find({
      _id: { $in: productIds },
      ...webFilter
    }).select('+business');
    if (session) productsQuery.session(session);
    const products = await productsQuery;

    if (products.length !== productIds.length) {
      throw new AppError('One or more products are unavailable', 404);
    }

    const productMap = new Map(products.map((p) => [String(p._id), p]));
    const [offerDetailsMap, saleMap] = await Promise.all([
      getActiveOfferDetailsMap(productIds, session),
      getSaleMap(productIds, session)
    ]);

    const decremented = [];
    const saleIncremented = [];
    const orderItems = [];
    const notices = [];
    let totalAmount = 0;

    try {
      const now = new Date();
      for (const [pid, qty] of qtyByProductId.entries()) {
        const product = productMap.get(pid);
        const updateOpts = session ? { session } : undefined;
        const result = await Product.updateOne(
          {
            _id: product._id,
            ...webFilter,
            ...onlineMinimum(qty)
          },
          { $inc: { stock: -qty } },
          updateOpts
        );

        if (result.modifiedCount !== 1) {
          throw new AppError(`Insufficient stock for ${product.name}`, 409);
        }
        decremented.push({ productId: product._id, quantity: qty, product });

        const prodDiscount = Number(product.discount) || 0;
        const offerInfo = offerDetailsMap.get(pid) || null;
        const offerDiscount = offerInfo ? offerInfo.discount : 0;
        const baseDiscount = Math.max(prodDiscount, offerDiscount);
        const saleInfo = saleMap.get(pid) || null;
        let effectiveDiscount = baseDiscount;
        let appliedSale = null;
        let appliedOffer =
          offerInfo && offerDiscount > prodDiscount ? offerInfo : null;

        if (saleInfo && saleInfo.discount >= baseDiscount) {
          // Enforce per-user limit if configured
          let limitExceeded = false;
          if (saleInfo.perUserLimit > 0) {
            const prevOrdersQuery = Order.find({
              user: user._id,
              status: { $ne: 'Cancelled' },
              'items.saleEventId': saleInfo.eventId,
              'items.product': product._id
            }).select('items');
            if (session) prevOrdersQuery.session(session);
            const prevOrders = await prevOrdersQuery.lean();
            let alreadyBought = 0;
            for (const po of prevOrders) {
              for (const li of po.items || []) {
                if (
                  String(li.product) === pid &&
                  String(li.saleEventId) === String(saleInfo.eventId)
                ) {
                  alreadyBought += Number(li.quantity) || 0;
                }
              }
            }
            if (alreadyBought + qty > saleInfo.perUserLimit) {
              limitExceeded = true;
              notices.push(
                `The ${saleInfo.title} price is no longer available for ${product.name} (per-user limit of ${saleInfo.perUserLimit} reached).`
              );
            }
          }

          if (!limitExceeded) {
            const elemMatch =
              saleInfo.saleStock > 0
                ? {
                    product: product._id,
                    saleStock: { $gt: 0 },
                    soldCount: { $lte: saleInfo.saleStock - qty }
                  }
                : { product: product._id };

            const saleUpdate = await SaleEvent.updateOne(
              {
                _id: saleInfo.eventId,
                isActive: true,
                startDate: { $lte: now },
                endDate: { $gte: now },
                items: { $elemMatch: elemMatch }
              },
              { $inc: { 'items.$.soldCount': qty } },
              updateOpts
            );

            if (saleUpdate.modifiedCount === 1) {
              effectiveDiscount = saleInfo.discount;
              appliedSale = saleInfo;
              appliedOffer = null;
              saleIncremented.push({
                eventId: saleInfo.eventId,
                productId: product._id,
                quantity: qty
              });
            } else {
              // Sale stock ran out or sale ended concurrently -> reprice to normal price + notice
              notices.push(
                `The ${saleInfo.title} price is no longer available for ${product.name}.`
              );
            }
          }
        }

        const finalUnitPrice = computeDiscountedPrice(product.price, effectiveDiscount);
        const lineTotal = Math.round(finalUnitPrice * qty * 100) / 100;
        totalAmount = Math.round((totalAmount + lineTotal) * 100) / 100;

        orderItems.push({
          product: product._id,
          productName: product.name,
          quantity: qty,
          unitPrice: product.price,
          discountPercent: effectiveDiscount,
          saleEventId: appliedSale ? appliedSale.eventId : null,
          saleTitle: appliedSale ? appliedSale.title : '',
          saleDiscount: appliedSale ? appliedSale.discount : 0,
          offerId: appliedOffer ? appliedOffer.offerId : null,
          offerTitle: appliedOffer ? appliedOffer.title : '',
          lineTotal
        });
      }

      const orderNumber = `ORD-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const orderPayload = {
        orderNumber,
        user: user._id,
        customerName: user.name,
        items: orderItems,
        totalAmount,
        status: 'Pending',
        notices,
        shippingAddress: {
          street: shippingAddress.street,
          city: shippingAddress.city,
          postalCode: shippingAddress.postalCode || '',
          country: shippingAddress.country || 'Pakistan',
          phone: shippingAddress.phone || user.phone || ''
        }
      };

      const createdOrders = await Order.create([orderPayload], session ? { session } : undefined);
      const order = createdOrders[0];
      if(session) await require('../services/books').reserve(session,order,productMap);

      if (clearCartAfterOrder) {
        await Cart.updateOne(
          { user: user._id },
          { $set: { items: [] } },
          session ? { session } : undefined
        );
      }

      return { order, decremented, notices };
    } catch (err) {
      // Compensate when running without multi-document transactions (standalone MongoDB)
      if (!session) {
        if (decremented.length > 0) {
          await Promise.all(
            decremented.map((d) =>
              Product.updateOne({ _id: d.productId }, { $inc: { stock: d.quantity } })
            )
          );
        }
        if (saleIncremented.length > 0) {
          await Promise.all(
            saleIncremented.map((s) =>
              SaleEvent.updateOne(
                { _id: s.eventId, 'items.product': s.productId },
                { $inc: { 'items.$.soldCount': -s.quantity } }
              )
            )
          );
        }
      }
      throw err;
    }
  };

  let outcome;
  if(!supportsTransactions() && process.env.NODE_ENV!=='test')throw new AppError('Checkout requires a transaction-capable database',503);
  if (supportsTransactions()) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        outcome = await runCore(session);
      });
    } finally {
      await session.endSession();
    }
  } else {
    outcome = await runCore(null);
  }

  // Non-critical post-order logs and low-stock notifications
  try {
    const { order, decremented } = outcome;
    const movements = decremented.map((d) => ({
      productName: d.product.name,
      type: 'OUT',
      quantity: d.quantity,
      reference: order.orderNumber
    }));
    await StockMovement.insertMany(movements);

    await Notification.create({
      targetRole: 'admin',
      type: 'NEW_ORDER',
      message: `New order ${order.orderNumber} placed (${order.items.length} item(s))`,
      relatedId: String(order._id)
    });

    for (const d of decremented) {
      const updated = await Product.findById(d.productId).lean();
      if (updated && updated.stock <= (updated.lowStockThreshold ?? 5)) {
        await LowStockAlert.create({
          productName: updated.name,
          remainingQty: updated.stock
        });
        await Notification.create({
          targetRole: 'admin',
          type: 'LOW_STOCK',
          message: `Low stock alert: ${updated.name} has ${updated.stock} unit(s) remaining`,
          relatedId: String(updated._id)
        });
      }
    }
  } catch {
    // Non-blocking audit/alert creation
  }

  clearSaleCache();
  return outcome.order;
}

module.exports = {
  computeDiscountedPrice,
  getActiveOfferDetailsMap,
  getActiveOfferDiscountMap,
  executeOrderPlacement
};

