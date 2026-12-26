const mongoose = require('mongoose');

const productImageSubSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, trim: true },
    isPrimary: { type: Boolean, default: false }
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    brand: { type: String, required: true, trim: true, maxlength: 80 },
    category: { type: String, required: true, trim: true, maxlength: 80, index: true },
    price: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0, max: 100 },
    channel: {type:String,enum:['online','pos','shared','allocated'],default:'online'},
    floor: {type:Number,min:0,default:0},
    business: {type:mongoose.Schema.Types.Mixed,select:false},
    stock: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    specs: { type: mongoose.Schema.Types.Mixed, default: {} },
    images: { type: [productImageSubSchema], default: [] },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

productSchema.query.web = function () {
  const {webFilter,publicProduct} = require('../utils/availability');
  return this.where(webFilter).lean().transform(r=>Array.isArray(r)?r.map(publicProduct):publicProduct(r));
};
productSchema.index({'business.sku':1},{unique:true,partialFilterExpression:{'business.sku':{$gt:''}}});
productSchema.index({ name: 'text', brand: 'text', category: 'text', description: 'text' });

// Stable pagination even when many products share a price or creation timestamp.
productSchema.index({ createdAt: -1, _id: -1 });
productSchema.index({ price: 1, _id: 1 });

module.exports = mongoose.model('Product', productSchema, 'products');
