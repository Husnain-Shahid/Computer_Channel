const express = require('express');
const Wishlist = require('../models/Wishlist');
const Product = require('../models/Product');
const { authenticate, authorize } = require('../middleware/auth');
const { assertValidObjectId } = require('../utils/validationSchemas');

const router = express.Router();

router.use(authenticate, authorize('customer'));

// GET /api/wishlist - returns current customer's wishlisted items with matching product details
router.get('/', async (req, res, next) => {
  try {
    const rawItems = await Wishlist.find({ userEmail: req.user.email }).sort({ addedAt: -1 }).lean();
    const productNames = rawItems.map((item) => item.productName).filter(Boolean);
    const products = productNames.length
      ? await Product.find({ name: { $in: productNames }, isActive: { $ne: false } }).lean()
      : [];
    const productMap = new Map(products.map((p) => [p.name, p]));

    const items = rawItems.map((item) => ({
      ...item,
      product: productMap.get(item.productName) || null
    }));

    res.json({ items });
  } catch (err) {
    next(err);
  }
});

// POST /api/wishlist/:productId - toggle wishlist for a product
router.post('/:productId', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.productId, 'Product');
    const product = await Product.findOne({ _id: req.params.productId, isActive: { $ne: false } }).lean();
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const existing = await Wishlist.findOne({
      userEmail: req.user.email,
      productName: product.name
    });

    if (existing) {
      await Wishlist.deleteOne({ _id: existing._id });
      return res.json({ wishlisted: false, productName: product.name });
    }

    await Wishlist.create({
      userEmail: req.user.email,
      productName: product.name
    });
    return res.status(201).json({ wishlisted: true, productName: product.name });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
