const mongoose = require('mongoose');

const stockAdjustmentSchema = new mongoose.Schema({
  productName: { type: String, required: true },
  adjustedBy: { type: String, required: true },
  previousStock: { type: Number, required: true },
  newStock: { type: Number, required: true },
  reason: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('StockAdjustment', stockAdjustmentSchema, 'stockAdjustments');