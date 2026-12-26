const express = require('express');
const {webFilter,onlineMinimum,publicProduct} = require('../utils/availability');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Offer = require('../models/Offer');
const DailyUpdate = require('../models/DailyUpdate');
const StoreSetting = require('../models/StoreSetting');
const Review = require('../models/Review');
const { optionalAuth } = require('../middleware/auth');
const { assertValidObjectId, escapeRegex } = require('../utils/validationSchemas');
const { getActiveOfferDiscountMap } = require('../utils/orderService');
const { getSaleMap, getEffectivePricing, getSaleCache, setSaleCache } = require('../utils/saleService');
const { getOfferStatus } = require('../models/Offer');

const router = express.Router();

const DEFAULT_STORE_INFO = {
  storeName: 'Computer Channel',
  address: 'Shop #14, Hafeez Center, Gulberg III, Lahore, Pakistan',
  googleMapsCoordinates: { lat: 31.5159, lng: 74.3435 },
  openingHours: 'Mon - Sat: 11:00 AM - 9:00 PM',
  phone: '+92-42-35761234',
  phones: ['+92-42-35761234', '+92-300-1234567']
};

// GET /api/products
router.get('/products', optionalAuth, async (req, res, next) => {
  try {
    const {
      category,
      brand,
      search,
      minPrice,
      maxPrice,
      inStock,
      sort,
      includeInactive,
      page = '1',
      limit = '24'
    } = req.query;

    const filter = { ...webFilter };
    const isAdmin = req.user && req.user.role === 'admin';
    if (!(isAdmin && includeInactive === 'true')) {
      filter.isActive = { $ne: false };
    }

    if (category && typeof category === 'string') {
      filter.category = new RegExp(`^${escapeRegex(category.trim())}$`, 'i');
    }
    if (brand && typeof brand === 'string') {
      filter.brand = new RegExp(`^${escapeRegex(brand.trim())}$`, 'i');
    }
    if (search && typeof search === 'string' && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: rx }, { brand: rx }, { category: rx }, { description: rx }];
    }
    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.price = {};
      if (minPrice !== undefined && !Number.isNaN(Number(minPrice))) {
        filter.price.$gte = Number(minPrice);
      }
      if (maxPrice !== undefined && !Number.isNaN(Number(maxPrice))) {
        filter.price.$lte = Number(maxPrice);
      }
      if (Object.keys(filter.price).length === 0) delete filter.price;
    }
    if (inStock === 'true') {
      Object.assign(filter,onlineMinimum(1));
    }

    const sortMap = {
      price_asc: { price: 1, _id: 1 },
      price_desc: { price: -1, _id: -1 },
      newest: { createdAt: -1, _id: -1 }
    };
    const sortQuery = Object.hasOwn(sortMap, sort) ? sortMap[sort] : sortMap.newest;

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 24, 1), 100);
    const skip = (pageNum - 1) * limitNum;

    const [products, total] = await Promise.all([
      Product.find(filter).sort(sortQuery).skip(skip).limit(limitNum).web(),
      Product.countDocuments(filter)
    ]);

    if (!products.length) {
      return res.json({
        products: [],
        pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) }
      });
    }
    const productIds = products.map((p) => p._id);
    const [ratingAgg, offerMap, saleMap] = await Promise.all([
      Review.aggregate([
        { $match: { product: { $in: productIds }, isApproved: true, isHidden: false } },
        {
          $group: {
            _id: '$product',
            averageRating: { $avg: '$rating' },
            reviewCount: { $sum: 1 }
          }
        }
      ]),
      getActiveOfferDiscountMap(productIds),
      getSaleMap(productIds)
    ]);
    const ratingMap = new Map(
      ratingAgg.map((r) => [
        String(r._id),
        { averageRating: Math.round(r.averageRating * 10) / 10, reviewCount: r.reviewCount }
      ])
    );

    const enrichedProducts = products.map((p) => {
      const pidStr = String(p._id);
      const stats = ratingMap.get(pidStr);
      const saleInfo = saleMap.get(pidStr) || null;
      const offerDisc = offerMap.get(pidStr) || 0;
      const { effectiveDiscount, finalPrice, saleWon } = getEffectivePricing({
        product: p,
        activeOfferDiscount: offerDisc,
        saleInfo
      });
      return {
        ...p,
        discount: effectiveDiscount,
        finalPrice,
        sale: saleWon ? saleInfo : null,
        averageRating: stats ? stats.averageRating : 0,
        reviewCount: stats ? stats.reviewCount : 0
      };
    });

    res.json({
      products: enrichedProducts,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:id
router.get('/products/:id', optionalAuth, async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Product');
    const isAdmin = req.user && req.user.role === 'admin';
    const filter = { _id: req.params.id };
    if (!isAdmin) {
      filter.isActive = { $ne: false };
    }
    const product = await Product.findOne(filter).web();
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    const [offerMap, saleMap] = await Promise.all([
      getActiveOfferDiscountMap([product._id]),
      getSaleMap([product._id])
    ]);
    const pidStr = String(product._id);
    const saleInfo = saleMap.get(pidStr) || null;
    const { effectiveDiscount, finalPrice, saleWon } = getEffectivePricing({
      product,
      activeOfferDiscount: offerMap.get(pidStr) || 0,
      saleInfo
    });
    return res.json({
      product: {
        ...product,
        discount: effectiveDiscount,
        finalPrice,
        sale: saleWon ? saleInfo : null
      }
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/categories
router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await Category.find().sort({ name: 1 });
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

// GET /api/offers/active
router.get('/offers/active', async (_req, res, next) => {
  try {
    const cached = getSaleCache('offers:active');
    if (cached) {
      return res.json(cached);
    }
    const now = new Date();
    const offers = await Offer.find({
      isActive: true,
      startDate: { $lte: now },
      endDate: { $gte: now }
    })
      .populate({path:'applicableProducts',match:webFilter,select:'name price discount brand category images stock floor channel',transform:publicProduct})
      .sort({ startDate: -1 })
      .lean();
    const payload = setSaleCache('offers:active', { offers });
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

// GET /api/offers/:slug
router.get('/offers/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase().trim();
    const offer = await Offer.findOne({ slug })
      .populate({path:'applicableProducts',match:webFilter,select:'name price discount brand category images stock specs floor channel',transform:publicProduct})
      .lean();
    if (!offer) {
      return res.status(404).json({ error: 'Offer not found' });
    }
    const status = getOfferStatus(offer);
    if (status === 'ended' || status === 'paused') {
      return res.status(404).json({ error: 'Offer is not active' });
    }
    return res.json({ offer: { ...offer, status } });
  } catch (err) {
    return next(err);
  }
});

// GET /api/daily-updates
router.get('/daily-updates', async (_req, res, next) => {
  try {
    const updates = await DailyUpdate.find().sort({ publishedDate: -1, createdAt: -1 });
    res.json({ updates });
  } catch (err) {
    next(err);
  }
});

// GET /api/store-info
router.get('/store-info', async (_req, res, next) => {
  try {
    const setting = await StoreSetting.findOne().lean();
    if (!setting) {
      return res.json({ storeInfo: DEFAULT_STORE_INFO });
    }
    return res.json({
      storeInfo: {
        storeName: setting.storeName,
        address: setting.address,
        googleMapsCoordinates: setting.googleMapsCoordinates,
        openingHours: setting.openingHours,
        phone: setting.phone,
        phones: setting.phones && setting.phones.length > 0 ? setting.phones : [setting.phone]
      }
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

