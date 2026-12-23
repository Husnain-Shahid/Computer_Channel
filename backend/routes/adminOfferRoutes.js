const express = require('express');
const { z } = require('zod');
const Offer = require('../models/Offer');
const { getOfferStatus, slugifyOfferTitle, RESERVED_OFFER_SLUGS } = require('../models/Offer');
const SaleEvent = require('../models/SaleEvent');
const Product = require('../models/Product');
const Order = require('../models/Order');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { objectIdString, assertValidObjectId } = require('../utils/validationSchemas');
const { computeDiscountedPrice } = require('../utils/orderService');
const { clearSaleCache } = require('../utils/saleService');

const router = express.Router();

router.use(authenticate, authorize('admin'));

const offerBodySchema = z
  .object({
    title: z.string().trim().min(2, 'Offer name must be at least 2 characters').max(80, 'Offer name must not exceed 80 characters'),
    slug: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(500).optional().default(''),
    discountPercentage: z.number().min(1, 'Discount must be between 1 and 95').max(95, 'Discount must be between 1 and 95'),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
    isActive: z.boolean().optional().default(true),
    bannerImage: z.string().trim().url().optional().or(z.literal('')).default(''),
    themeColor: z.string().trim().max(30).optional().default('#0B4392'),
    applicableProducts: z.array(objectIdString).optional().default([])
  })
  .strict();

const updateOfferBodySchema = offerBodySchema.partial();

const previewSchema = z
  .object({
    discountPercentage: z.number().min(1).max(95),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    productIds: z.array(objectIdString).optional().default([]),
    storeWide: z.boolean().optional().default(false),
    ignoreOfferId: objectIdString.optional()
  })
  .strict();

const bulkItemsSchema = z
  .object({
    add: z.array(objectIdString).optional().default([]),
    remove: z.array(objectIdString).optional().default([])
  })
  .strict();

async function ensureUniqueOfferSlug(requestedSlug, excludeId = null) {
  let base = slugifyOfferTitle(requestedSlug);
  if (RESERVED_OFFER_SLUGS.has(base)) {
    base = `${base}-deal`;
  }
  let candidate = base;
  let counter = 2;

  while (true) {
    const query = { slug: candidate };
    if (excludeId) query._id = { $ne: excludeId };
    const exists = await Offer.exists(query);
    if (!exists) return candidate;
    candidate = `${base}-${counter}`;
    counter += 1;
  }
}

async function assertActiveProducts(productIds) {
  if (!Array.isArray(productIds) || productIds.length === 0) return;
  const uniqueIds = Array.from(new Set(productIds.map(String)));
  const count = await Product.countDocuments({
    _id: { $in: uniqueIds },
    isActive: { $ne: false }
  });
  if (count !== uniqueIds.length) {
    const err = new Error('One or more selected products do not exist or are inactive');
    err.statusCode = 400;
    throw err;
  }
}

// GET /api/admin/offers/slug-check?slug=&excludeId=
router.get('/slug-check', async (req, res, next) => {
  try {
    const raw = String(req.query.slug || '').trim().toLowerCase();
    const excludeId = req.query.excludeId ? String(req.query.excludeId) : null;
    if (excludeId) assertValidObjectId(excludeId, 'Offer');

    if (!raw || RESERVED_OFFER_SLUGS.has(raw) || !/^[a-z0-9-]+$/.test(raw)) {
      const suggestion = await ensureUniqueOfferSlug(raw || 'offer', excludeId);
      return res.json({ available: false, suggestion });
    }

    const query = { slug: raw };
    if (excludeId) query._id = { $ne: excludeId };
    const exists = await Offer.exists(query);
    if (exists) {
      const suggestion = await ensureUniqueOfferSlug(raw, excludeId);
      return res.json({ available: false, suggestion });
    }
    return res.json({ available: true, suggestion: raw });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/offers/preview
router.post('/preview', validate(previewSchema), async (req, res, next) => {
  try {
    const {
      discountPercentage,
      startDate,
      endDate,
      productIds,
      storeWide,
      ignoreOfferId
    } = req.body;

    const productFilter = storeWide
      ? { isActive: { $ne: false } }
      : { _id: { $in: productIds }, isActive: { $ne: false } };

    const products = await Product.find(productFilter)
      .select('name price discount costPrice')
      .lean();

    const now = new Date();
    const winStart = startDate ? new Date(startDate) : now;
    const winEnd = endDate ? new Date(endDate) : new Date(now.getTime() + 7 * 86400_000);

    const otherOfferQuery = {
      isActive: true,
      startDate: { $lte: winEnd },
      endDate: { $gte: winStart }
    };
    if (ignoreOfferId) otherOfferQuery._id = { $ne: ignoreOfferId };

    const [overlappingOffers, overlappingSales] = await Promise.all([
      Offer.find(otherOfferQuery).select('title discountPercentage applicableProducts').lean(),
      SaleEvent.find({
        isActive: true,
        startDate: { $lte: winEnd },
        endDate: { $gte: winStart }
      })
        .select('title items')
        .lean()
    ]);

    let willGetOffer = 0;
    let beatenCount = 0;

    const items = products.map((prod) => {
      const pidStr = String(prod._id);
      const basePrice = Number(prod.price) || 0;
      const priceWithOffer = computeDiscountedPrice(basePrice, discountPercentage);
      const saving = Math.round((basePrice - priceWithOffer) * 100) / 100;
      const conflicts = [];

      const prodDiscount = Number(prod.discount) || 0;
      if (prodDiscount > 0) {
        conflicts.push({
          type: 'product_discount',
          title: 'Product Discount',
          discount: prodDiscount,
          wins: prodDiscount >= discountPercentage
        });
      }

      for (const sale of overlappingSales) {
        const match = (sale.items || []).find((i) => String(i.product) === pidStr);
        if (match) {
          conflicts.push({
            type: 'sale',
            title: sale.title,
            discount: match.discountPercentage,
            wins: match.discountPercentage >= discountPercentage
          });
        }
      }

      for (const other of overlappingOffers) {
        const isGlobal = !other.applicableProducts || other.applicableProducts.length === 0;
        const matches =
          isGlobal || other.applicableProducts.some((id) => String(id) === pidStr);
        if (matches) {
          conflicts.push({
            type: 'offer',
            title: other.title,
            discount: other.discountPercentage,
            wins: other.discountPercentage > discountPercentage
          });
        }
      }

      const beaten = conflicts.some((c) => c.wins);
      if (beaten) {
        beatenCount += 1;
      } else {
        willGetOffer += 1;
      }

      return {
        productId: pidStr,
        basePrice,
        priceWithOffer,
        saving,
        conflicts
      };
    });

    return res.json({
      summary: { willGetOffer, beatenCount },
      items
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/offers?status=&q=&sort=&page=&limit=
router.get('/', async (req, res, next) => {
  try {
    const {
      status = '',
      q = '',
      sort = 'newest',
      page = '1',
      limit = '20'
    } = req.query;

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [allOffers, allStatsAgg, stats30dAgg] = await Promise.all([
      Offer.find().lean(),
      Order.aggregate([
        { $match: { status: { $ne: 'Cancelled' } } },
        { $unwind: '$items' },
        { $match: { 'items.offerId': { $ne: null } } },
        {
          $group: {
            _id: '$items.offerId',
            unitsSold: { $sum: '$items.quantity' },
            revenue: { $sum: '$items.lineTotal' }
          }
        }
      ]),
      Order.aggregate([
        {
          $match: {
            status: { $ne: 'Cancelled' },
            createdAt: { $gte: thirtyDaysAgo }
          }
        },
        { $unwind: '$items' },
        { $match: { 'items.offerId': { $ne: null } } },
        {
          $group: {
            _id: null,
            unitsSold30d: { $sum: '$items.quantity' },
            revenue30d: { $sum: '$items.lineTotal' }
          }
        }
      ])
    ]);

    const statsMap = new Map(
      allStatsAgg.map((s) => [
        String(s._id),
        { unitsSold: s.unitsSold || 0, revenue: Math.round((s.revenue || 0) * 100) / 100 }
      ])
    );

    const statusCounts = { all: 0, live: 0, scheduled: 0, ended: 0, paused: 0 };

    const enriched = allOffers.map((o) => {
      const computedStatus = getOfferStatus(o, now);
      statusCounts.all += 1;
      statusCounts[computedStatus] += 1;
      const st = statsMap.get(String(o._id)) || { unitsSold: 0, revenue: 0 };
      return {
        ...o,
        status: computedStatus,
        productCount:
          !o.applicableProducts || o.applicableProducts.length === 0
            ? null
            : o.applicableProducts.length,
        stats: st
      };
    });

    let filtered = enriched;
    if (status && ['live', 'scheduled', 'ended', 'paused'].includes(String(status))) {
      filtered = filtered.filter((o) => o.status === status);
    }
    if (q && typeof q === 'string' && q.trim()) {
      const rx = q.trim().toLowerCase();
      filtered = filtered.filter(
        (o) =>
          (o.title || '').toLowerCase().includes(rx) ||
          (o.slug || '').toLowerCase().includes(rx)
      );
    }

    const sortKey = String(sort || 'newest');
    filtered.sort((a, b) => {
      if (sortKey === 'ending_soon') {
        return new Date(a.endDate).getTime() - new Date(b.endDate).getTime();
      }
      if (sortKey === 'biggest_discount') {
        return (b.discountPercentage || 0) - (a.discountPercentage || 0);
      }
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const total = filtered.length;
    const paginated = filtered.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    const thirtySummary = stats30dAgg[0] || { unitsSold30d: 0, revenue30d: 0 };

    return res.json({
      offers: paginated,
      statusCounts,
      summary: {
        liveCount: statusCounts.live,
        scheduledCount: statusCounts.scheduled,
        unitsSold30d: thirtySummary.unitsSold30d || 0,
        revenue30d: Math.round((thirtySummary.revenue30d || 0) * 100) / 100
      },
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      }
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/offers/:id
router.get('/:id', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Offer');
    const offer = await Offer.findById(req.params.id)
      .populate('applicableProducts', 'name brand category price discount costPrice stock images')
      .lean();
    if (!offer) {
      return res.status(404).json({ error: 'Offer not found' });
    }
    return res.json({
      offer: {
        ...offer,
        status: getOfferStatus(offer)
      }
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/offers
router.post('/', validate(offerBodySchema), async (req, res, next) => {
  try {
    const start = new Date(req.body.startDate);
    const end = new Date(req.body.endDate);
    if (end.getTime() <= start.getTime()) {
      return res.status(400).json({ error: 'End date must be after start date' });
    }

    if (req.body.slug && RESERVED_OFFER_SLUGS.has(req.body.slug.toLowerCase())) {
      return res.status(400).json({ error: `Slug "${req.body.slug}" is reserved` });
    }

    await assertActiveProducts(req.body.applicableProducts);
    const slug = await ensureUniqueOfferSlug(req.body.slug || req.body.title);

    const offer = await Offer.create({
      ...req.body,
      slug,
      startDate: start,
      endDate: end
    });

    clearSaleCache();
    return res.status(201).json({
      offer: { ...offer.toObject(), status: getOfferStatus(offer) }
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/admin/offers/:id
router.put('/:id', validate(updateOfferBodySchema), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Offer');
    const existing = await Offer.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Offer not found' });
    }

    const nextStart = req.body.startDate ? new Date(req.body.startDate) : existing.startDate;
    const nextEnd = req.body.endDate ? new Date(req.body.endDate) : existing.endDate;
    if (nextEnd.getTime() <= nextStart.getTime()) {
      return res.status(400).json({ error: 'End date must be after start date' });
    }

    if (req.body.slug !== undefined) {
      const requested = req.body.slug.toLowerCase();
      if (RESERVED_OFFER_SLUGS.has(requested)) {
        return res.status(400).json({ error: `Slug "${requested}" is reserved` });
      }
      existing.slug = await ensureUniqueOfferSlug(requested, existing._id);
    }

    if (req.body.applicableProducts !== undefined) {
      await assertActiveProducts(req.body.applicableProducts);
      existing.applicableProducts = req.body.applicableProducts;
    }

    const scalarFields = [
      'title',
      'description',
      'discountPercentage',
      'isActive',
      'bannerImage',
      'themeColor'
    ];
    for (const f of scalarFields) {
      if (req.body[f] !== undefined) {
        existing[f] = req.body[f];
      }
    }
    existing.startDate = nextStart;
    existing.endDate = nextEnd;

    await existing.save();
    clearSaleCache();
    return res.json({
      offer: { ...existing.toObject(), status: getOfferStatus(existing) }
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/admin/offers/:id/items
router.put('/:id/items', validate(bulkItemsSchema), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Offer');
    const offer = await Offer.findById(req.params.id);
    if (!offer) {
      return res.status(404).json({ error: 'Offer not found' });
    }

    const { add = [], remove = [] } = req.body;
    await assertActiveProducts(add);

    const removeSet = new Set(remove.map(String));
    const currentSet = new Set(
      (offer.applicableProducts || []).map(String).filter((id) => !removeSet.has(id))
    );
    for (const id of add) {
      currentSet.add(String(id));
    }
    offer.applicableProducts = Array.from(currentSet);
    await offer.save();

    clearSaleCache();
    return res.json({ offer: { ...offer.toObject(), status: getOfferStatus(offer) } });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/offers/:id/duplicate
router.post('/:id/duplicate', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Offer');
    const source = await Offer.findById(req.params.id).lean();
    if (!source) {
      return res.status(404).json({ error: 'Offer not found' });
    }

    const newTitle = `${source.title} (copy)`.slice(0, 80);
    const newSlug = await ensureUniqueOfferSlug(`${source.slug || source.title}-copy`);
    const now = Date.now();
    const duration = Math.max(
      new Date(source.endDate).getTime() - new Date(source.startDate).getTime(),
      24 * 60 * 60 * 1000
    );
    const startDate = new Date(now + 24 * 60 * 60 * 1000);
    const endDate = new Date(startDate.getTime() + duration);

    const copy = await Offer.create({
      title: newTitle,
      slug: newSlug,
      description: source.description || '',
      discountPercentage: source.discountPercentage,
      startDate,
      endDate,
      isActive: false,
      bannerImage: source.bannerImage || '',
      themeColor: source.themeColor || '#0B4392',
      applicableProducts: source.applicableProducts || []
    });

    clearSaleCache();
    return res.status(201).json({
      offer: { ...copy.toObject(), status: getOfferStatus(copy) }
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/offers/:id/end-now
router.post('/:id/end-now', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Offer');
    const offer = await Offer.findById(req.params.id);
    if (!offer) {
      return res.status(404).json({ error: 'Offer not found' });
    }
    const now = new Date();
    if (new Date(offer.startDate).getTime() >= now.getTime()) {
      offer.startDate = new Date(now.getTime() - 1000);
    }
    offer.endDate = now;
    await offer.save();

    clearSaleCache();
    return res.json({
      offer: { ...offer.toObject(), status: getOfferStatus(offer) }
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/admin/offers/:id
router.delete('/:id', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Offer');
    const deleted = await Offer.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Offer not found' });
    }
    clearSaleCache();
    return res.json({ message: 'Offer deleted' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
