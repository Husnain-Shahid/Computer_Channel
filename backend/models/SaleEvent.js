const mongoose = require('mongoose');

const RESERVED_SLUGS = new Set(['admin', 'new', 'api', 'sale', 'sales']);

const saleItemSubSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    discountPercentage: {
      type: Number,
      required: true,
      min: [1, 'Discount must be at least 1%'],
      max: [95, 'Discount must not exceed 95%']
    },
    saleStock: {
      type: Number,
      default: 0,
      min: 0
    },
    soldCount: {
      type: Number,
      default: 0,
      min: 0
    },
    perUserLimit: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  { _id: false }
);

const saleEventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Sale title is required'],
      trim: true,
      maxlength: [80, 'Sale title must not exceed 80 characters']
    },
    slug: {
      type: String,
      required: [true, 'Sale slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    tagline: {
      type: String,
      trim: true,
      maxlength: 160,
      default: ''
    },
    badgeText: {
      type: String,
      trim: true,
      maxlength: 30,
      default: 'SALE'
    },
    bannerImage: {
      type: String,
      trim: true,
      default: ''
    },
    themeColor: {
      type: String,
      trim: true,
      default: '#ff6a00'
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required']
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
      validate: {
        validator: function (val) {
          if (!this.startDate || !val) return true;
          return new Date(val).getTime() > new Date(this.startDate).getTime();
        },
        message: 'End date must be after start date'
      }
    },
    isActive: {
      type: Boolean,
      default: true
    },
    showSplash: {
      type: Boolean,
      default: true
    },
    items: {
      type: [saleItemSubSchema],
      default: []
    }
  },
  { timestamps: true }
);

saleEventSchema.index({ startDate: 1, endDate: 1, isActive: 1 });
saleEventSchema.index({ 'items.product': 1 });

function getStatus(event, now = new Date()) {
  if (!event) return 'ended';
  if (!event.isActive) return 'paused';
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const startMs = new Date(event.startDate).getTime();
  const endMs = new Date(event.endDate).getTime();
  if (nowMs < startMs) return 'scheduled';
  if (nowMs > endMs) return 'ended';
  return 'live';
}

function slugifyTitle(title) {
  const base = String(title || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!base || RESERVED_SLUGS.has(base)) {
    return `${base || 'mega'}-sale`;
  }
  return base;
}

saleEventSchema.virtual('status').get(function () {
  return getStatus(this);
});

const SaleEvent = mongoose.model('SaleEvent', saleEventSchema, 'sale_events');

module.exports = SaleEvent;
module.exports.getStatus = getStatus;
module.exports.slugifyTitle = slugifyTitle;
module.exports.RESERVED_SLUGS = RESERVED_SLUGS;
