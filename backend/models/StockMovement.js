const mongoose = require('mongoose');

const stockMovementSchema = new mongoose.Schema({
  productName: { type: String, required: true },
  type: { type: String, enum: ['IN', 'OUT'], required: true },
  quantity: { type: Number, required: true },
  reference: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('StockMovement', stockMovementSchema, 'stockMovements');