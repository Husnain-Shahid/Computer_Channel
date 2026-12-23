const mongoose = require('mongoose');

const productImageSchema = new mongoose.Schema({
  productName: { type: String, required: true },
  imageUrl: { type: String, required: true },
  displayOrder: { type: Number, default: 1 },
  isPrimary: { type: Boolean, default: false }
});

module.exports = mongoose.model('ProductImage', productImageSchema, 'productImages');