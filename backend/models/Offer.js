const mongoose = require('mongoose');

const RESERVED_OFFER_SLUGS = new Set(['admin', 'new', 'api', 'offers', 'active']);

function slugifyOfferTitle(title) {
  const base = String(title || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!base || RESERVED_OFFER_SLUGS.has(base)) {
    return `${base || 'offer'}-deal`;
  }
  return base;
}

function getOfferStatus(offer, now = new Date()) {
  if (!offer) return 'ended';
  if (!offer.isActive) return 'paused';
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const startMs = new Date(offer.startDate).getTime();
  const endMs = new Date(offer.endDate).getTime();
  if (nowMs < startMs) return 'scheduled';
  if (nowMs > endMs) return 'ended';
  return 'live';
}

const offerSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    slug: { type: String, unique: true, sparse: true, lowercase: true, trim: true, index: true },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    discountPercentage: { type: Number, required: true, min: 1, max: 95 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
    bannerImage: { type: String, trim: true, default: '' },
    themeColor: { type: String, trim: true, default: '#0B4392' },
    applicableProducts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }]
  },
  { timestamps: true }
);

offerSchema.pre('validate', function () {
  if (!this.slug && this.title) {
    this.slug = `${slugifyOfferTitle(this.title)}-${Date.now().toString(36).slice(-4)}`;
  }
});

const Offer = mongoose.model('Offer', offerSchema, 'offers');

module.exports = Offer;
module.exports.getOfferStatus = getOfferStatus;
module.exports.slugifyOfferTitle = slugifyOfferTitle;
module.exports.RESERVED_OFFER_SLUGS = RESERVED_OFFER_SLUGS;
