const mongoose = require('mongoose');

const orderItemSubSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    productName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    saleEventId: { type: mongoose.Schema.Types.ObjectId, ref: 'SaleEvent', default: null },
    saleTitle: { type: String, default: '' },
    saleDiscount: { type: Number, default: 0, min: 0, max: 95 },
    offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', default: null },
    offerTitle: { type: String, default: '' },
    lineTotal: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    customerName: { type: String, required: true, trim: true },
    items: {
      type: [orderItemSubSchema],
      required: true,
      validate: [(arr) => Array.isArray(arr) && arr.length > 0, 'Order must contain at least one item']
    },
    totalAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'],
      default: 'Pending'
    },
    notices: {
      type: [String],
      default: []
    },
    shippingAddress: {
      street: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true },
      postalCode: { type: String, trim: true, default: '' },
      country: { type: String, trim: true, default: 'Pakistan' },
      phone: { type: String, trim: true, default: '' }
    }
  },
  { timestamps: true }
);

orderSchema.index({ 'items.offerId': 1 });

module.exports = mongoose.model('Order', orderSchema, 'orders');
