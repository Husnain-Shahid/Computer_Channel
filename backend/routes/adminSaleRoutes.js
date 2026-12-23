const express = require('express');
const { z } = require('zod');
const SaleEvent = require('../models/SaleEvent');
const { getStatus, slugifyTitle, RESERVED_SLUGS } = require('../models/SaleEvent');
const Product = require('../models/Product');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { objectIdString, assertValidObjectId } = require('../utils/validationSchemas');
const { clearSaleCache } = require('../utils/saleService');

const router = express.Router();

router.use(authenticate, authorize('admin'));

const saleItemInputSchema = z
  .object({
    product: objectIdString,
    discountPercentage: z.number().min(1).max(95),
    saleStock: z.number().int().min(0).optional().default(0),
    perUserLimit: z.number().int().min(0).optional().default(0)
  })
  .strict();

const createSaleSchema = z
  .object({
    title: z.string().trim().min(2).max(80),
    slug: z.string().trim().min(2).max(100).optional(),
    tagline: z.string().trim().max(160).optional().default(''),
    badgeText: z.string().trim().max(30).optional().default('SALE'),
    bannerImage: z.string().trim().url().optional().or(z.literal('')).default(''),
    themeColor: z.string().trim().max(30).optional().default('#ff6a00'),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
    isActive: z.boolean().optional().default(true),
    showSplash: z.boolean().optional().default(true),
    items: z.array(saleItemInputSchema).optional().default([])
  })
  .strict();

const updateSaleSchema = createSaleSchema.partial();

const bulkItemsSchema = z
  .object({
    add: z.array(saleItemInputSchema).optional().default([]),
    update: z.array(saleItemInputSchema).optional().default([]),
    remove: z.array(objectIdString).optional().default([])
  })
  .strict();

async function ensureUniqueSlug(requestedSlug, excludeId = null) {
  let base = slugifyTitle(requestedSlug);
  if (RESERVED_SLUGS.has(base)) {
    base = `${base}-sale`;
  }
  let candidate = base;
  let counter = 2;

  while (true) {
    const query = { slug: candidate };
    if (excludeId) query._id = { $ne: excludeId };
    const exists = await SaleEvent.exists(query);
    if (!exists) return candidate;
    candidate = `${base}-${counter}`;
    counter += 1;
  }
}

async function assertValidActiveProducts(items) {
  if (!Array.isArray(items) || items.length === 0) return;
  const ids = items.map((i) => i.product);
  const count = await Product.countDocuments({
    _id: { $in: ids },
    isActive: { $ne: false }
  });
  const uniqueIds = new Set(ids.map(String));
  if (count !== uniqueIds.size) {
    const err = new Error('One or more selected products do not exist or are inactive');
    err.statusCode = 400;
    throw err;
  }
}

function formatAdminSale(ev) {
  const obj = typeof ev.toObject === 'function' ? ev.toObject() : ev;
  const items = obj.items || [];
  const totalSoldUnits = items.reduce((sum, i) => sum + (Number(i.soldCount) || 0), 0);
  return {
    ...obj,
    status: getStatus(obj),
    productCount: items.length,
    totalSoldUnits
  };
}

// GET /api/admin/sales
router.get('/', async (_req, res, next) => {
  try {
    const events = await SaleEvent.find().sort({ createdAt: -1 }).lean();
    res.json({ sales: events.map(formatAdminSale) });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/sales/:id
router.get('/:id', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'SaleEvent');
    const ev = await SaleEvent.findById(req.params.id)
      .populate('items.product', 'name brand category price discount stock images costPrice isActive')
      .lean();
    if (!ev) {
      return res.status(404).json({ error: 'Sale event not found' });
    }
    return res.json({ sale: formatAdminSale(ev) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/sales
router.post('/', validate(createSaleSchema), async (req, res, next) => {
  try {
    const {
      title,
      slug,
      tagline,
      badgeText,
      bannerImage,
      themeColor,
      startDate,
      endDate,
      isActive,
      showSplash,
      items
    } = req.body;

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (end.getTime() <= start.getTime()) {
      return res.status(400).json({ error: 'End date must be after start date' });
    }

    if (slug && RESERVED_SLUGS.has(slug.toLowerCase())) {
      return res.status(400).json({ error: `Slug "${slug}" is reserved` });
    }

    await assertValidActiveProducts(items);
    const finalSlug = await ensureUniqueSlug(slug || title);

    const created = await SaleEvent.create({
      title,
      slug: finalSlug,
      tagline,
      badgeText: badgeText || 'SALE',
      bannerImage: bannerImage || '',
      themeColor: themeColor || '#ff6a00',
      startDate: start,
      endDate: end,
      isActive,
      showSplash,
      items: items.map((i) => ({ ...i, soldCount: 0 }))
    });

    clearSaleCache();
    return res.status(201).json({ sale: formatAdminSale(created) });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/admin/sales/:id
router.put('/:id', validate(updateSaleSchema), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'SaleEvent');
    const existing = await SaleEvent.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Sale event not found' });
    }

    const nextStart = req.body.startDate ? new Date(req.body.startDate) : existing.startDate;
    const nextEnd = req.body.endDate ? new Date(req.body.endDate) : existing.endDate;
    if (nextEnd.getTime() <= nextStart.getTime()) {
      return res.status(400).json({ error: 'End date must be after start date' });
    }

    if (req.body.slug !== undefined) {
      const requested = req.body.slug.toLowerCase();
      if (RESERVED_SLUGS.has(requested)) {
        return res.status(400).json({ error: `Slug "${requested}" is reserved` });
      }
      existing.slug = await ensureUniqueSlug(requested, existing._id);
    }

    if (req.body.items !== undefined) {
      await assertValidActiveProducts(req.body.items);
      const soldMap = new Map(
        (existing.items || []).map((i) => [String(i.product), Number(i.soldCount) || 0])
      );
      existing.items = req.body.items.map((i) => ({
        ...i,
        soldCount: soldMap.get(String(i.product)) || 0
      }));
    }

    const scalarFields = [
      'title',
      'tagline',
      'badgeText',
      'bannerImage',
      'themeColor',
      'isActive',
      'showSplash'
    ];
    for (const field of scalarFields) {
      if (req.body[field] !== undefined) {
        existing[field] = req.body[field];
      }
    }
    existing.startDate = nextStart;
    existing.endDate = nextEnd;

    await existing.save();
    clearSaleCache();
    return res.json({ sale: formatAdminSale(existing) });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/admin/sales/:id/items (bulk add/update/remove)
router.put('/:id/items', validate(bulkItemsSchema), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'SaleEvent');
    const ev = await SaleEvent.findById(req.params.id);
    if (!ev) {
      return res.status(404).json({ error: 'Sale event not found' });
    }

    const { add = [], update = [], remove = [] } = req.body;
    await assertValidActiveProducts([...add, ...update]);

    const removeSet = new Set(remove.map(String));
    const itemMap = new Map();
    for (const item of ev.items || []) {
      const pid = String(item.product);
      if (!removeSet.has(pid)) {
        itemMap.set(pid, {
          product: item.product,
          discountPercentage: item.discountPercentage,
          saleStock: item.saleStock,
          soldCount: item.soldCount || 0,
          perUserLimit: item.perUserLimit
        });
      }
    }

    for (const item of add) {
      const pid = String(item.product);
      const existing = itemMap.get(pid);
      itemMap.set(pid, {
        product: item.product,
        discountPercentage: item.discountPercentage,
        saleStock: item.saleStock ?? 0,
        soldCount: existing ? existing.soldCount : 0,
        perUserLimit: item.perUserLimit ?? 0
      });
    }

    for (const item of update) {
      const pid = String(item.product);
      const existing = itemMap.get(pid);
      itemMap.set(pid, {
        product: item.product,
        discountPercentage: item.discountPercentage,
        saleStock: item.saleStock ?? 0,
        soldCount: existing ? existing.soldCount : 0,
        perUserLimit: item.perUserLimit ?? 0
      });
    }

    ev.items = Array.from(itemMap.values());
    await ev.save();
    clearSaleCache();
    return res.json({ sale: formatAdminSale(ev) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/sales/:id/duplicate
router.post('/:id/duplicate', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'SaleEvent');
    const source = await SaleEvent.findById(req.params.id).lean();
    if (!source) {
      return res.status(404).json({ error: 'Sale event not found' });
    }

    const newTitle = `${source.title} (copy)`.slice(0, 80);
    const newSlug = await ensureUniqueSlug(`${source.slug}-copy`);

    const now = Date.now();
    const duration = Math.max(
      new Date(source.endDate).getTime() - new Date(source.startDate).getTime(),
      24 * 60 * 60 * 1000
    );
    const startDate = new Date(now + 24 * 60 * 60 * 1000);
    const endDate = new Date(startDate.getTime() + duration);

    const copy = await SaleEvent.create({
      title: newTitle,
      slug: newSlug,
      tagline: source.tagline || '',
      badgeText: source.badgeText || 'SALE',
      bannerImage: source.bannerImage || '',
      themeColor: source.themeColor || '#ff6a00',
      startDate,
      endDate,
      isActive: false,
      showSplash: source.showSplash,
      items: (source.items || []).map((i) => ({
        product: i.product,
        discountPercentage: i.discountPercentage,
        saleStock: i.saleStock || 0,
        soldCount: 0,
        perUserLimit: i.perUserLimit || 0
      }))
    });

    clearSaleCache();
    return res.status(201).json({ sale: formatAdminSale(copy) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/sales/:id/end-now
router.post('/:id/end-now', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'SaleEvent');
    const ev = await SaleEvent.findById(req.params.id);
    if (!ev) {
      return res.status(404).json({ error: 'Sale event not found' });
    }

    const now = new Date();
    if (new Date(ev.startDate).getTime() >= now.getTime()) {
      ev.startDate = new Date(now.getTime() - 1000);
    }
    ev.endDate = now;
    await ev.save();

    clearSaleCache();
    return res.json({ sale: formatAdminSale(ev) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/admin/sales/:id
router.delete('/:id', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'SaleEvent');
    const deleted = await SaleEvent.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Sale event not found' });
    }
    clearSaleCache();
    return res.json({ message: 'Sale event deleted' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
