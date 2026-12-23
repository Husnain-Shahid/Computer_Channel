const mongoose = require('mongoose');
const SaleEvent = require('../models/SaleEvent');

const DEFAULT_CACHE_TTL_MS = 45_000;
const responseCache = new Map();

function getSaleCache(key) {
  const entry = responseCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return undefined;
  }
  return entry.value;
}

function setSaleCache(key, value, ttlMs = DEFAULT_CACHE_TTL_MS) {
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

function clearSaleCache() {
  responseCache.clear();
}

function computeDiscountedPrice(price, discountPercent) {
  const safeDiscount = Math.min(Math.max(Number(discountPercent) || 0, 0), 95);
  return Math.round(Number(price || 0) * (1 - safeDiscount / 100) * 100) / 100;
}

/**
 * Finds all live SaleEvents for the given productIds.
 * - Skips items where saleStock > 0 && soldCount >= saleStock (sold out at sale price).
 * - If a product is in multiple live events, the highest discountPercentage wins.
 */
async function getSaleMap(productIds, session = null) {
  const map = new Map();
  if (!Array.isArray(productIds) || productIds.length === 0) {
    return map;
  }

  const validObjectIds = productIds
    .map((id) => String(id))
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (validObjectIds.length === 0) {
    return map;
  }

  const now = new Date();
  const query = SaleEvent.find({
    isActive: true,
    startDate: { $lte: now },
    endDate: { $gte: now },
    'items.product': { $in: validObjectIds }
  });
  if (session) query.session(session);
  const liveEvents = await query.lean();

  const targetSet = new Set(validObjectIds.map((id) => String(id)));

  for (const ev of liveEvents) {
    for (const item of ev.items || []) {
      const pidStr = String(item.product);
      if (!targetSet.has(pidStr)) continue;

      const saleStock = Number(item.saleStock) || 0;
      const soldCount = Number(item.soldCount) || 0;

      // Skip if limited saleStock is exhausted
      if (saleStock > 0 && soldCount >= saleStock) {
        continue;
      }

      const discount = Number(item.discountPercentage) || 0;
      const existing = map.get(pidStr);
      if (!existing || discount > existing.discount) {
        const remaining = saleStock > 0 ? Math.max(0, saleStock - soldCount) : null;
        const soldPercent =
          saleStock > 0 ? Math.min(100, Math.round((soldCount / saleStock) * 100)) : null;

        map.set(pidStr, {
          discount,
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
        });
      }
    }
  }

  return map;
}

function getEffectivePricing({ product, activeOfferDiscount = 0, saleInfo = null }) {
  const productDiscount = Number(product?.discount) || 0;
  const offerDiscount = Number(activeOfferDiscount) || 0;
  const saleDiscount = saleInfo ? Number(saleInfo.discount) || 0 : 0;

  const effectiveDiscount = Math.max(productDiscount, offerDiscount, saleDiscount);
  const finalPrice = computeDiscountedPrice(product?.price || 0, effectiveDiscount);
  const saleWon = Boolean(saleInfo && saleDiscount > 0 && saleDiscount >= Math.max(productDiscount, offerDiscount));

  return {
    effectiveDiscount,
    finalPrice,
    saleWon
  };
}

module.exports = {
  getSaleMap,
  getEffectivePricing,
  computeDiscountedPrice,
  getSaleCache,
  setSaleCache,
  clearSaleCache
};
