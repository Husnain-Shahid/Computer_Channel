const mongoose = require('mongoose');

const orderStatusHistorySchema = new mongoose.Schema({
  orderId: { type: String, required: true },
  previousStatus: { type: String, required: true },
  newStatus: { type: String, required: true },
  updatedBy: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('OrderStatusHistory', orderStatusHistorySchema, 'orderStatusHistory');