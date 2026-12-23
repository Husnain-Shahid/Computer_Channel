const mongoose = require('mongoose');

const saleSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  totalRevenue: { type: Number, required: true },
  transactionDate: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Sale', saleSchema, 'sales');