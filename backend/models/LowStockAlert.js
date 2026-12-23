const mongoose = require('mongoose');

const lowStockAlertSchema = new mongoose.Schema({
  productName: { type: String, required: true },
  remainingQty: { type: Number, required: true },
  isResolved: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('LowStockAlert', lowStockAlertSchema, 'lowStockAlerts');