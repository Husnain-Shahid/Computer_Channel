const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema({
  userEmail: { type: String, required: true },
  productName: { type: String, required: true },
  quantity: { type: Number, required: true, default: 1 },
  unitPrice: { type: Number, required: true }
});

module.exports = mongoose.model('CartItem', cartItemSchema, 'cartItems');