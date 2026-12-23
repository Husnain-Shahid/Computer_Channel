const express = require('express');
const SaleEvent = require('../models/SaleEvent');
const { getStatus } = require('../models/SaleEvent');
const Product = require('../models/Product');
const {
  computeDiscountedPrice,
  getSaleCache,
  setSaleCache
} = require('../utils/saleService');

const router = express.Router();

function buildSaleItemInfo(ev, item) {
  const saleStock = Number(item.saleStock) || 0;
  const soldCount = Number(item.soldCount) || 0;
  const remaining = saleStock > 0 ? Math.max(0, saleStock - soldCount) : null;
  const soldPercent =
    saleStock > 0 ? Math.min(100, Math.round((soldCount / saleStock) * 100)) : null;

  return {
    discount: Number(item.discountPercentage) || 0,
    eventId: String(ev._id),
    title: ev.title,
    slug: ev.slug,
    endsAt: ev.endDate,
    saleStock,
    soldCount,
    remaining,
    soldPercent,
    perUserLimit: Number(item.perUserLimit) || 0,
    themeColor: ev.themeColor || '#ff6a00',
    badgeText: ev.badgeText || 'SALE'
  };
}

// GET /api/sales/active
router.get('/active', async (_req, res, next) => {
  try {
    const cached = getSaleCache('sales:active');
    if (cached) {
      return res.json({
        serverNow: new Date().toISOString(),
        ...cached
      });
    }

    const now = new Date();
    const fourteenDaysLater = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const [liveEvents, upcomingEvent] = await Promise.all([
      SaleEvent.find({
        isActive: true,
        startDate: { $lte: now },
        endDate: { $gte: now }
      })
        .sort({ startDate: 1 })
        .lean(),
      SaleEvent.findOne({
        isActive: true,
        startDate: { $gt: now, $lte: fourteenDaysLater }
      })
        .sort({ startDate: 1 })
        .lean()
    ]);

    const allProductIds = [];
    for (const ev of liveEvents) {
      for (const item of ev.items || []) {
        allProductIds.push(item.product);
      }
    }

    const activeProducts = allProductIds.length
      ? await Product.find({ _id: { $in: allProductIds }, isActive: { $ne: false } }).lean()
      : [];
    const productMap = new Map(activeProducts.map((p) => [String(p._id), p]));

    const live = liveEvents.map((ev) => {
      const validProducts = [];
      let maxDiscount = 0;

      for (const item of ev.items || []) {
        const prod = productMap.get(String(item.product));
        if (!prod) continue;
        const saleStock = Number(item.saleStock) || 0;
        const soldCount = Number(item.soldCount) || 0;
        if (saleStock > 0 && soldCount >= saleStock) continue;

        const disc = Number(item.discountPercentage) || 0;
        if (disc > maxDiscount) maxDiscount = disc;

        const effectiveDiscount = Math.max(Number(prod.discount) || 0, disc);
        const finalPrice = computeDiscountedPrice(prod.price, effectiveDiscount);

        validProducts.push({
          ...prod,
          discount: effectiveDiscount,
          finalPrice,
          sale: buildSaleItemInfo(ev, item)
        });
      }

      validProducts.sort((a, b) => (b.sale?.discount || 0) - (a.sale?.discount || 0));

      return {
        _id: String(ev._id),
        title: ev.title,
        slug: ev.slug,
        tagline: ev.tagline || '',
        badgeText: ev.badgeText || 'SALE',
        themeColor: ev.themeColor || '#ff6a00',
        bannerImage: ev.bannerImage || '',
        startDate: ev.startDate,
        endDate: ev.endDate,
        showSplash: Boolean(ev.showSplash),
        status: 'live',
        maxDiscount,
        productCount: validProducts.length,
        products: validProducts.slice(0, 8)
      };
    });

    const upcoming = upcomingEvent
      ? {
          _id: String(upcomingEvent._id),
          title: upcomingEvent.title,
          slug: upcomingEvent.slug,
          tagline: upcomingEvent.tagline || '',
          badgeText: upcomingEvent.badgeText || 'SALE',
          themeColor: upcomingEvent.themeColor || '#ff6a00',
          bannerImage: upcomingEvent.bannerImage || '',
          startDate: upcomingEvent.startDate,
          endDate: upcomingEvent.endDate,
          status: 'scheduled',
          productCount: (upcomingEvent.items || []).length
        }
      : null;

    const payload = setSaleCache('sales:active', { live, upcoming });
    return res.json({
      serverNow: new Date().toISOString(),
      ...payload
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/sales/:slug
router.get('/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase().trim();
    const {
      category = '',
      sort = 'discount',
      page = '1',
      limit = '24'
    } = req.query;

    const cacheKey = `sales:slug:${slug}:${category}:${sort}:${page}:${limit}`;
    const cached = getSaleCache(cacheKey);
    if (cached) {
      return res.json({
        serverNow: new Date().toISOString(),
        ...cached
      });
    }

    const ev = await SaleEvent.findOne({ slug }).lean();
    if (!ev) {
      return res.status(404).json({ error: 'Sale event not found' });
    }

    const now = new Date();
    const status = getStatus(ev, now);
    const eventMeta = {
      _id: String(ev._id),
      title: ev.title,
      slug: ev.slug,
      tagline: ev.tagline || '',
      badgeText: ev.badgeText || 'SALE',
      themeColor: ev.themeColor || '#ff6a00',
      bannerImage: ev.bannerImage || '',
      startDate: ev.startDate,
      endDate: ev.endDate,
      isActive: ev.isActive,
      showSplash: ev.showSplash,
      status
    };

    // Scheduled / paused / ended events do not return sale-priced products
    if (status !== 'live') {
      const payload = setSaleCache(cacheKey, {
        event: eventMeta,
        categories: [],
        products: [],
        pagination: { page: 1, limit: 24, total: 0, pages: 0 }
      });
      return res.json({
        serverNow: new Date().toISOString(),
        ...payload
      });
    }

    const productIds = (ev.items || []).map((i) => i.product);
    const activeProducts = productIds.length
      ? await Product.find({ _id: { $in: productIds }, isActive: { $ne: false } }).lean()
      : [];
    const productMap = new Map(activeProducts.map((p) => [String(p._id), p]));

    const categoryCounts = new Map();
    const allLiveProducts = [];

    for (const item of ev.items || []) {
      const prod = productMap.get(String(item.product));
      if (!prod) continue;
      const saleStock = Number(item.saleStock) || 0;
      const soldCount = Number(item.soldCount) || 0;
      if (saleStock > 0 && soldCount >= saleStock) continue;

      const saleInfo = buildSaleItemInfo(ev, item);
      const effectiveDiscount = Math.max(Number(prod.discount) || 0, saleInfo.discount);
      const finalPrice = computeDiscountedPrice(prod.price, effectiveDiscount);

      if (prod.category) {
        categoryCounts.set(prod.category, (categoryCounts.get(prod.category) || 0) + 1);
      }

      allLiveProducts.push({
        ...prod,
        discount: effectiveDiscount,
        finalPrice,
        sale: saleInfo
      });
    }

    const categories = Array.from(categoryCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));

    let filtered = allLiveProducts;
    if (category && typeof category === 'string' && category.trim()) {
      const catLower = category.trim().toLowerCase();
      filtered = filtered.filter((p) => (p.category || '').toLowerCase() === catLower);
    }

    const sortKey = String(sort || 'discount');
    filtered.sort((a, b) => {
      if (sortKey === 'price_asc') return (a.finalPrice || 0) - (b.finalPrice || 0);
      if (sortKey === 'price_desc') return (b.finalPrice || 0) - (a.finalPrice || 0);
      if (sortKey === 'almost_sold_out') {
        const aPct = a.sale?.soldPercent ?? -1;
        const bPct = b.sale?.soldPercent ?? -1;
        return bPct - aPct;
      }
      if (sortKey === 'newest') {
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      }
      // Default: biggest discount
      return (b.sale?.discount || 0) - (a.sale?.discount || 0);
    });

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 24, 1), 100);
    const total = filtered.length;
    const startIdx = (pageNum - 1) * limitNum;
    const paginated = filtered.slice(startIdx, startIdx + limitNum);

    const payload = setSaleCache(cacheKey, {
      event: eventMeta,
      categories,
      products: paginated,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      }
    });

    return res.json({
      serverNow: new Date().toISOString(),
      ...payload
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
