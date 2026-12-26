const crypto = require('crypto');
const express = require('express');
const { v2: cloudinary } = require('cloudinary');
const { z } = require('zod');
const { config } = require('../config/env');
const User = require('../models/User');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Order = require('../models/Order');
const OrderStatusHistory = require('../models/OrderStatusHistory');
const Invoice = require('../models/Invoice');
const Offer = require('../models/Offer');
const DailyUpdate = require('../models/DailyUpdate');
const Review = require('../models/Review');
const ReviewModerationLog = require('../models/ReviewModerationLog');
const Notification = require('../models/Notification');
const LowStockAlert = require('../models/LowStockAlert');
const StockAdjustment = require('../models/StockAdjustment');
const StockMovement = require('../models/StockMovement');
const StoreSetting = require('../models/StoreSetting');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  assertValidObjectId,
  objectIdString,
  strongPasswordSchema,
  phoneSchema
} = require('../utils/validationSchemas');

const router = express.Router();

// Every /api/admin/* route requires an authenticated admin
router.use(authenticate, authorize('admin'));

cloudinary.config({
  cloud_name: config.cloudinary.cloudName,
  api_key: config.cloudinary.apiKey,
  api_secret: config.cloudinary.apiSecret,
  secure: true
});

const ALLOWED_IMAGE_TYPES = new Map([
  ['jpg', 'jpg'],
  ['jpeg', 'jpg'],
  ['png', 'png'],
  ['webp', 'webp'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp']
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const NEXT_ORDER_STATUS = {
  Pending: 'Confirmed',
  Confirmed: 'Processing',
  Processing: 'Shipped',
  Shipped: 'Delivered'
};

// Validation schemas
const uploadSignSchema = z
  .object({
    fileType: z.string().trim().toLowerCase(),
    fileSize: z.number().int().positive()
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!ALLOWED_IMAGE_TYPES.has(data.fileType)) {
      ctx.addIssue({
        code: 'custom',
        path: ['fileType'],
        message: 'Only jpg, png, and webp images are allowed'
      });
    }
    if (data.fileSize > MAX_UPLOAD_BYTES) {
      ctx.addIssue({
        code: 'custom',
        path: ['fileSize'],
        message: 'File size must not exceed 5 MB'
      });
    }
  });

const productImageSchema = z
  .object({
    url: z.string().trim().url(),
    publicId: z.string().trim().max(200).optional(),
    isPrimary: z.boolean().optional()
  })
  .strict();

const createProductSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    brand: z.string().trim().min(1).max(80),
    category: z.string().trim().min(1).max(80),
    channel: z.enum(['online','pos','shared']).optional(),
    price: z.number().min(0),
    discount: z.number().min(0).max(95).optional().default(0),
    stock: z.number().int().min(0),
    lowStockThreshold: z.number().int().min(0).optional().default(5),
    description: z.string().trim().max(2000).optional().default(''),
    specs: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
    images: z.array(productImageSchema).max(10).optional().default([]),
    isActive: z.boolean().optional().default(true)
  })
  .strict();

const updateProductSchema = createProductSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'Provide at least one field to update' }
);

const stockUpdateSchema = z
  .object({
    stock: z.number().int().min(0).optional(),
    delta: z.number().int().optional(),
    reason: z.string().trim().min(2).max(300)
  })
  .strict()
  .refine((d) => d.stock !== undefined || d.delta !== undefined, {
    message: 'Provide either stock or delta'
  });

const categorySchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    slug: z.string().trim().min(2).max(100).toLowerCase().optional(),
    description: z.string().trim().max(500).optional().default(''),
    imageUrl: z.string().trim().url().optional().or(z.literal(''))
  })
  .strict();

const updateCategorySchema = categorySchema.partial().refine(
  (d) => Object.keys(d).length > 0,
  { message: 'Provide at least one field to update' }
);

const orderStatusSchema = z
  .object({
    status: z.enum(['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered'])
  })
  .strict();

const offerSchema = z
  .object({
    title: z.string().trim().min(2).max(150),
    description: z.string().trim().max(500).optional().default(''),
    discountPercentage: z.number().min(1).max(95),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    isActive: z.boolean().optional().default(true),
    applicableProducts: z.array(objectIdString).optional().default([])
  })
  .strict()
  .refine((d) => d.endDate > d.startDate, {
    message: 'endDate must be after startDate'
  });

const updateOfferSchema = z
  .object({
    title: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(500).optional(),
    discountPercentage: z.number().min(1).max(95).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    isActive: z.boolean().optional(),
    applicableProducts: z.array(objectIdString).optional()
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Provide at least one field to update'
  });

const dailyUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(150),
    content: z.string().trim().min(2).max(2000),
    publishedDate: z.coerce.date().optional()
  })
  .strict();

const updateDailyUpdateSchema = dailyUpdateSchema.partial().refine(
  (d) => Object.keys(d).length > 0,
  { message: 'Provide at least one field to update' }
);

const moderateReviewSchema = z
  .object({
    isApproved: z.boolean().optional(),
    isHidden: z.boolean().optional()
  })
  .strict()
  .refine((d) => d.isApproved !== undefined || d.isHidden !== undefined, {
    message: 'Provide isApproved or isHidden'
  });

const createAdminUserSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    email: z.string().trim().toLowerCase().email(),
    password: strongPasswordSchema,
    phone: phoneSchema.optional(),
    // Ignored if passed; POST /admin/users creates admins only
    role: z.any().optional()
  })
  .strict();

const updateUserSchema = z
  .object({
    isActive: z.boolean().optional(),
    role: z.enum(['customer', 'admin']).optional()
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Provide isActive or role to update'
  });

const storeInfoSchema = z
  .object({
    storeName: z.string().trim().min(2).max(120),
    address: z.string().trim().min(5).max(300),
    googleMapsCoordinates: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180)
      })
      .strict(),
    openingHours: z.string().trim().min(2).max(200),
    phone: z.string().trim().min(5).max(30),
    phones: z.array(z.string().trim().min(5).max(30)).optional()
  })
  .strict();

function toSlug(name) {
  return String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// ==========================================
// 1. Signed Cloudinary Upload Params (Step 7)
// ==========================================
router.post('/uploads/sign', validate(uploadSignSchema), (req, res) => {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'computer-channel/products';
  const paramsToSign = {
    timestamp,
    folder,
    allowed_formats: 'jpg,jpeg,png,webp'
  };

  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    config.cloudinary.apiSecret
  );

  return res.json({
    signature,
    timestamp,
    cloudName: config.cloudinary.cloudName,
    apiKey: config.cloudinary.apiKey,
    folder,
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
    maxFileSizeBytes: MAX_UPLOAD_BYTES,
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudinary.cloudName}/image/upload`
  });
});

// ==========================================
// 2. Products CRUD & Stock
// ==========================================
router.get('/products', async (_req, res, next) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.json({ products });
  } catch (err) {
    next(err);
  }
});

router.post('/products', validate(createProductSchema), async (req, res, next) => {
  try {
    const product = await Product.create(req.body);
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

router.put('/products/:id', validate(updateProductSchema), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Product');
    const { stock, channel, ...changes } = req.body;
    if(channel!==undefined)return res.status(400).json({error:'Change channels in Business inventory'});
    const product = await Product.findOneAndUpdate(
      { _id:req.params.id, ...(stock===undefined ? {} : {stock}) },
      { $set: changes },
      { returnDocument: 'after', runValidators: true }
    );
    if (!product) {
      return res.status(409).json({ error: 'Product or stock changed. Refresh before editing.' });
    }
    require('../utils/saleService').clearSaleCache();
    return res.json({ product });
  } catch (err) {
    return next(err);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Product');
    const deleted = await Product.findByIdAndUpdate(req.params.id,{isActive:false});
    require('../utils/saleService').clearSaleCache();
    if (!deleted) {
      return res.status(404).json({ error: 'Product not found' });
    }
    return res.json({ message: 'Product archived' });
  } catch (err) {
    return next(err);
  }
});

router.put('/products/:id/stock', validate(stockUpdateSchema), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Product');
    const product = await Product.findById(req.params.id).select('+business');
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const previousStock = product.stock;
    const nextStock =
      req.body.stock !== undefined ? req.body.stock : previousStock + req.body.delta;
    if (nextStock < 0) {
      return res.status(400).json({ error: 'Resulting stock cannot be negative' });
    }

    if(product.channel==='allocated'||product.business?.units) return res.status(409).json({error:'Use business inventory for managed stock'});
    const result=await Product.updateOne({_id:product._id,stock:previousStock,updatedAt:product.updatedAt},{stock:nextStock});
    if(!result.modifiedCount && previousStock!==nextStock)return res.status(409).json({error:'Stock changed. Refresh inventory.'});
    product.stock=nextStock;
    product.business=undefined;

    const diff = nextStock - previousStock;
    try {
      await StockAdjustment.create({
        productName: product.name,
        adjustedBy: req.user.email,
        previousStock,
        newStock: nextStock,
        reason: req.body.reason
      });
      if (diff !== 0) {
        await StockMovement.create({
          productName: product.name,
          type: diff > 0 ? 'IN' : 'OUT',
          quantity: Math.abs(diff),
          reference: `Stock Adjustment: ${req.body.reason}`
        });
      }
      if (nextStock <= (product.lowStockThreshold ?? 5)) {
        await LowStockAlert.create({ productName: product.name, remainingQty: nextStock });
      } else {
        await LowStockAlert.updateMany(
          { productName: product.name, isResolved: false },
          { $set: { isResolved: true } }
        );
      }
    } catch {
      // Non-blocking audit records
    }

    return res.json({ product });
  } catch (err) {
    return next(err);
  }
});

// ==========================================
// 3. Categories CRUD
// ==========================================
router.post('/categories', validate(categorySchema), async (req, res, next) => {
  try {
    const slug = req.body.slug || toSlug(req.body.name);
    const category = await Category.create({ ...req.body, slug });
    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

router.put('/categories/:id', validate(updateCategorySchema), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Category');
    const update = { ...req.body };
    if (update.name && !update.slug) {
      update.slug = toSlug(update.name);
    }
    const category = await Category.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { returnDocument: 'after', runValidators: true }
    );
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }
    return res.json({ category });
  } catch (err) {
    return next(err);
  }
});

router.delete('/categories/:id', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Category');
    const deleted = await Category.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Category not found' });
    }
    return res.json({ message: 'Category deleted' });
  } catch (err) {
    return next(err);
  }
});

// ==========================================
// 4. Orders & Status Transitions
// ==========================================
router.get('/orders', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status && typeof req.query.status === 'string') {
      filter.status = req.query.status;
    }
    const orders = await Order.find(filter)
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Order');
    const order = await Order.findById(req.params.id).populate('user', 'name email phone');
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    return res.json({ order });
  } catch (err) {
    return next(err);
  }
});

router.put('/orders/:id/status', validate(orderStatusSchema), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Order');
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const expectedNext = NEXT_ORDER_STATUS[order.status];
    if (!expectedNext || req.body.status !== expectedNext) {
      return res.status(400).json({
        error: `Invalid order status transition from ${order.status} to ${req.body.status}`
      });
    }

    const previousStatus = order.status;
    const changed = await require('../services/books').transition(order,req.body.status,req.user);
    order.status=changed.status;

    try {
      await OrderStatusHistory.create({
        orderId: order.orderNumber,
        previousStatus,
        newStatus: req.body.status,
        updatedBy: req.user.email
      });
    } catch {
      // Non-blocking audit
    }

    return res.json({ order });
  } catch (err) {
    return next(err);
  }
});

// ==========================================
// 5. Sales Summary & Charts
// ==========================================
router.get('/sales/summary', async (_req, res, next) => {
  try {
    const [summary] = await Order.aggregate([
      { $match: { status: { $ne: 'Cancelled' } } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$totalAmount' },
          totalOrders: { $sum: 1 },
          averageOrderValue: { $avg: '$totalAmount' }
        }
      }
    ]);

    const statusCounts = await Order.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    res.json({
      summary: {
        totalRevenue: Math.round(((summary && summary.totalRevenue) || 0) * 100) / 100,
        totalOrders: (summary && summary.totalOrders) || 0,
        averageOrderValue: Math.round(((summary && summary.averageOrderValue) || 0) * 100) / 100,
        ordersByStatus: statusCounts.reduce((acc, row) => {
          acc[row._id] = row.count;
          return acc;
        }, {})
      }
    });
  } catch (err) {
    next(err);
  }
});

router.get('/sales/charts', async (_req, res, next) => {
  try {
    const dailyRevenue = await Order.aggregate([
      { $match: { status: { $ne: 'Cancelled' } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          revenue: { $sum: '$totalAmount' },
          orders: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } },
      { $limit: 30 }
    ]);

    res.json({
      charts: {
        dailyRevenue: dailyRevenue.map((d) => ({
          date: d._id,
          revenue: Math.round(d.revenue * 100) / 100,
          orders: d.orders
        }))
      }
    });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 6. Daily Updates (Offers handled in adminOfferRoutes.js)
// ==========================================

router.post('/daily-updates', validate(dailyUpdateSchema), async (req, res, next) => {
  try {
    const update = await DailyUpdate.create({
      ...req.body,
      createdBy: req.user._id
    });
    res.status(201).json({ update });
  } catch (err) {
    next(err);
  }
});

router.put('/daily-updates/:id', validate(updateDailyUpdateSchema), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'DailyUpdate');
    const update = await DailyUpdate.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { returnDocument: 'after', runValidators: true }
    );
    if (!update) {
      return res.status(404).json({ error: 'Daily update not found' });
    }
    return res.json({ update });
  } catch (err) {
    return next(err);
  }
});

router.delete('/daily-updates/:id', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'DailyUpdate');
    const deleted = await DailyUpdate.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Daily update not found' });
    }
    return res.json({ message: 'Daily update deleted' });
  } catch (err) {
    return next(err);
  }
});

// ==========================================
// 7. Reviews Moderation
// ==========================================
router.get('/reviews', async (_req, res, next) => {
  try {
    const reviews = await Review.find()
      .populate('user', 'name email')
      .populate('product', 'name')
      .sort({ createdAt: -1 });
    res.json({ reviews });
  } catch (err) {
    next(err);
  }
});

router.put('/reviews/:id', validate(moderateReviewSchema), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Review');
    const review = await Review.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { returnDocument: 'after' }
    );
    if (!review) {
      return res.status(404).json({ error: 'Review not found' });
    }

    try {
      const action = review.isHidden ? 'HIDDEN' : review.isApproved ? 'APPROVED' : 'HIDDEN';
      await ReviewModerationLog.create({
        reviewId: String(review._id),
        action,
        moderatorEmail: req.user.email
      });
    } catch {
      // Non-blocking audit
    }

    return res.json({ review });
  } catch (err) {
    return next(err);
  }
});

router.delete('/reviews/:id', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Review');
    const deleted = await Review.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Review not found' });
    }

    try {
      await ReviewModerationLog.create({
        reviewId: String(deleted._id),
        action: 'DELETED',
        moderatorEmail: req.user.email
      });
    } catch {
      // Non-blocking audit
    }

    return res.json({ message: 'Review deleted' });
  } catch (err) {
    return next(err);
  }
});

// ==========================================
// 8. Invoices Generation
// ==========================================
router.post('/invoices/:orderId', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.orderId, 'Order');
    const order = await Order.findById(req.params.orderId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const existing = await Invoice.findOne({ order: order._id });
    if (existing) {
      return res.status(200).json({ invoice: existing });
    }

    const invoiceNumber = `INV-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const invoice = await Invoice.create({
      invoiceNumber,
      order: order._id,
      orderNumber: order.orderNumber,
      user: order.user,
      customerName: order.customerName,
      items: order.items.map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountPercent: item.discountPercent,
        lineTotal: item.lineTotal
      })),
      grandTotal: order.totalAmount,
      generatedBy: req.user._id
    });

    return res.status(201).json({ invoice });
  } catch (err) {
    return next(err);
  }
});

// ==========================================
// 9. Dashboard, Notifications & Store Info
// ==========================================
router.get('/dashboard', async (_req, res, next) => {
  try {
    const [
      totalProducts,
      lowStockProducts,
      totalCustomers,
      totalOrders,
      pendingOrders,
      revenueAgg,
      recentOrders
    ] = await Promise.all([
      Product.countDocuments(),
      Product.find({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } }).select('name stock lowStockThreshold'),
      User.countDocuments({ role: 'customer' }),
      Order.countDocuments(),
      Order.countDocuments({ status: 'Pending' }),
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' } } },
        { $group: { _id: null, totalRevenue: { $sum: '$totalAmount' } } }
      ]),
      Order.find().sort({ createdAt: -1 }).limit(5).select('orderNumber customerName totalAmount status createdAt')
    ]);

    res.json({
      dashboard: {
        totalProducts,
        lowStockCount: lowStockProducts.length,
        lowStockProducts,
        totalCustomers,
        totalOrders,
        pendingOrders,
        totalRevenue: Math.round(((revenueAgg[0] && revenueAgg[0].totalRevenue) || 0) * 100) / 100,
        recentOrders
      }
    });
  } catch (err) {
    next(err);
  }
});

router.get('/notifications', async (_req, res, next) => {
  try {
    const [notifications, lowStockAlerts] = await Promise.all([
      Notification.find({ targetRole: 'admin' }).sort({ createdAt: -1 }).limit(50),
      LowStockAlert.find({ isResolved: false }).sort({ createdAt: -1 }).limit(50)
    ]);
    res.json({ notifications, lowStockAlerts });
  } catch (err) {
    next(err);
  }
});

router.put('/notifications/:id/read', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Notification');
    const notification = await Notification.findByIdAndUpdate(
      req.params.id,
      { $set: { isRead: true } },
      { returnDocument: 'after' }
    );
    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    return res.json({ notification });
  } catch (err) {
    return next(err);
  }
});

router.put('/store-info', validate(storeInfoSchema), async (req, res, next) => {
  try {
    let setting = await StoreSetting.findOne();
    if (!setting) {
      setting = await StoreSetting.create(req.body);
    } else {
      Object.assign(setting, req.body);
      await setting.save();
    }
    return res.json({ storeInfo: setting });
  } catch (err) {
    return next(err);
  }
});

// ==========================================
// 10. Admin User Management (with self-harm & last-admin guards)
// ==========================================
router.get('/users', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.role === 'customer' || req.query.role === 'admin') {
      filter.role = req.query.role;
    }
    const users = await User.find(filter).sort({ createdAt: -1 });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.post('/users', validate(createAdminUserSchema), async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body;
    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const admin = await User.create({
      name,
      email,
      password,
      ...(phone ? { phone } : {}),
      role: 'admin',
      isActive: true
    });

    return res.status(201).json({ user: admin });
  } catch (err) {
    return next(err);
  }
});

router.put('/users/:id', validate(updateUserSchema), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'User');
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    const isSelf = String(req.user._id) === String(targetUser._id);
    const wantsDeactivate = req.body.isActive === false;
    const wantsDemote = req.body.role === 'customer' && targetUser.role === 'admin';

    if (isSelf && (wantsDeactivate || wantsDemote)) {
      return res.status(403).json({
        error: 'Administrators cannot deactivate or demote their own account'
      });
    }

    if (targetUser.role === 'admin' && targetUser.isActive && (wantsDeactivate || wantsDemote)) {
      const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: true });
      if (activeAdminCount <= 1) {
        return res.status(400).json({
          error: 'Cannot deactivate or demote the last remaining active administrator'
        });
      }
    }

    if (req.body.isActive !== undefined) {
      targetUser.isActive = req.body.isActive;
      if (req.body.isActive === false) {
        targetUser.refreshTokenHash = null;
      }
    }
    if (req.body.role !== undefined) {
      targetUser.role = req.body.role;
    }

    await targetUser.save();
    return res.json({ user: targetUser });
  } catch (err) {
    return next(err);
  }
});

router.delete('/users/:id', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'User');
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (String(req.user._id) === String(targetUser._id)) {
      return res.status(403).json({ error: 'Administrators cannot delete their own account' });
    }

    if (targetUser.role === 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin' });
      if (adminCount <= 1) {
        return res.status(400).json({ error: 'Cannot delete the last remaining administrator' });
      }
    }

    await User.deleteOne({ _id: targetUser._id });
    return res.json({ message: 'User deleted' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

