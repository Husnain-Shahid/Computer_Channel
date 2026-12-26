const express = require('express');
const { z } = require('zod');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { objectIdString, assertValidObjectId } = require('../utils/validationSchemas');
const { computeDiscountedPrice, getActiveOfferDiscountMap } = require('../utils/orderService');
const { getSaleMap } = require('../utils/saleService');

const router = express.Router();

// Admins do not shop: all /api/cart endpoints return 403 for admins
router.use(authenticate, authorize('customer'));

const addToCartSchema = z
  .object({
    productId: objectIdString,
    quantity: z.number().int().min(1).max(100).optional().default(1)
  })
  .strict();

const updateCartSchema = z
  .object({
    productId: objectIdString.optional(),
    quantity: z.number().int().min(0).max(100)
  })
  .strict();

const deleteCartSchema = z
  .object({
    productId: objectIdString.optional()
  })
  .strict();

async function buildCartResponse(cartDoc) {
  if (!cartDoc || !cartDoc.items || cartDoc.items.length === 0) {
    return { items: [], subtotal: 0 };
  }

  const productIds = cartDoc.items.map((i) => i.product);
  const [products, offerMap, saleMap] = await Promise.all([
    Product.find({
      _id: { $in: productIds },
      isActive: { $ne: false }
    }).web(),
    getActiveOfferDiscountMap(productIds),
    getSaleMap(productIds)
  ]);
  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const items = [];
  let subtotal = 0;

  for (const item of cartDoc.items) {
    const product = productMap.get(String(item.product));
    if (!product) continue;

    const pidStr = String(product._id);
    const baseDiscount = Math.max(
      Number(product.discount) || 0,
      offerMap.get(pidStr) || 0
    );
    const saleInfo = saleMap.get(pidStr) || null;
    const effectiveDiscount = Math.max(baseDiscount, saleInfo ? saleInfo.discount : 0);
    const effectiveUnitPrice = computeDiscountedPrice(product.price, effectiveDiscount);
    const lineTotal = Math.round(effectiveUnitPrice * item.quantity * 100) / 100;
    subtotal = Math.round((subtotal + lineTotal) * 100) / 100;

    items.push({
      product: {
        _id: product._id,
        name: product.name,
        brand: product.brand,
        category: product.category,
        price: product.price,
        discount: effectiveDiscount,
        effectiveUnitPrice,
        stock: product.stock,
        images: product.images || [],
        sale: saleInfo && saleInfo.discount >= baseDiscount ? saleInfo : null
      },
      quantity: item.quantity,
      lineTotal
    });
  }

  return { items, subtotal };
}

// GET /api/cart
router.get('/', async (req, res, next) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id }).lean();
    const payload = await buildCartResponse(cart);
    res.json({ cart: payload });
  } catch (err) {
    next(err);
  }
});

// POST /api/cart
router.post('/', validate(addToCartSchema), async (req, res, next) => {
  try {
    const { productId, quantity } = req.body;
    const [product, existingCart] = await Promise.all([
      Product.findOne({ _id: productId, isActive: { $ne: false } }).web(),
      Cart.findOne({ user: req.user._id })
    ]);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const cart = existingCart || new Cart({ user: req.user._id, items: [] });

    const existing = cart.items.find((item) => String(item.product) === productId);
    const newQty = (existing ? existing.quantity : 0) + quantity;
    if (product.stock < newQty) {
      return res.status(409).json({
        error: `Insufficient stock for ${product.name}. Available: ${product.stock}`
      });
    }

    if (existing) {
      existing.quantity = newQty;
    } else {
      cart.items.push({ product: product._id, quantity });
    }

    await cart.save();
    const payload = await buildCartResponse(cart.toObject());
    return res.status(200).json({ cart: payload });
  } catch (err) {
    return next(err);
  }
});

async function handleUpdateCartItem(req, res, next) {
  try {
    const productId = req.params.productId || req.body.productId;
    if (!productId) {
      return res.status(400).json({ error: 'productId is required' });
    }
    assertValidObjectId(productId, 'Product');

    const { quantity } = req.body;
    const [cart, product] = await Promise.all([
      Cart.findOne({ user: req.user._id }),
      quantity === 0 ? Promise.resolve(null) : Product.findOne({ _id: productId, isActive: { $ne: false } }).web()
    ]);
    if (!cart) {
      return res.status(404).json({ error: 'Cart not found' });
    }

    if (quantity === 0) {
      cart.items = cart.items.filter((item) => String(item.product) !== productId);
      await cart.save();
      const payload = await buildCartResponse(cart.toObject());
      return res.json({ cart: payload });
    }

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    if (product.stock < quantity) {
      return res.status(409).json({
        error: `Insufficient stock for ${product.name}. Available: ${product.stock}`
      });
    }

    const existing = cart.items.find((item) => String(item.product) === productId);
    if (existing) {
      existing.quantity = quantity;
    } else {
      cart.items.push({ product: product._id, quantity });
    }

    await cart.save();
    const payload = await buildCartResponse(cart.toObject());
    return res.json({ cart: payload });
  } catch (err) {
    return next(err);
  }
}

router.put('/', validate(updateCartSchema), handleUpdateCartItem);
router.put('/:productId', validate(updateCartSchema), handleUpdateCartItem);

async function handleDeleteCart(req, res, next) {
  try {
    const productId = req.params.productId || req.query.productId || req.body?.productId;
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      return res.json({ cart: { items: [], subtotal: 0 } });
    }

    if (productId) {
      assertValidObjectId(productId, 'Product');
      cart.items = cart.items.filter((item) => String(item.product) !== String(productId));
    } else {
      cart.items = [];
    }

    await cart.save();
    const payload = await buildCartResponse(cart.toObject());
    return res.json({ cart: payload });
  } catch (err) {
    return next(err);
  }
}

router.delete('/', validate(deleteCartSchema), handleDeleteCart);
router.delete('/:productId', handleDeleteCart);

module.exports = router;
