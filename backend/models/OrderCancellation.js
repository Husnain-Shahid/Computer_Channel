const mongoose = require('mongoose');

const orderCancellationSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  reason: { type: String, required: true },
  cancelledBy: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('OrderCancellation', orderCancellationSchema, 'orderCancellations');