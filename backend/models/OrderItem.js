const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  orderId: { type: String, required: true },
  productName: { type: String, required: true },
  quantity: { type: Number, required: true },
  priceSnapshot: { type: Number, required: true },
  discountSnapshot: { type: Number, default: 0 }
});

module.exports = mongoose.model('OrderItem', orderItemSchema, 'orderItems');