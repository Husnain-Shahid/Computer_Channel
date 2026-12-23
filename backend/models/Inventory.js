const mongoose = require('mongoose');

const inventorySchema = new mongoose.Schema({
  productName: { type: String, required: true, unique: true },
  currentStock: { type: Number, required: true, default: 0 },
  lowStockThreshold: { type: Number, required: true, default: 5 }
});

module.exports = mongoose.model('Inventory', inventorySchema, 'inventory');