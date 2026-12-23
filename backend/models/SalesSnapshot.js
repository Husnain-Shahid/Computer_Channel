const mongoose = require('mongoose');

const salesSnapshotSchema = new mongoose.Schema({
  periodType: { type: String, required: true }, // Daily, Weekly, Monthly
  date: { type: String, required: true },
  totalOrders: { type: Number, required: true },
  totalRevenue: { type: Number, required: true }
});

module.exports = mongoose.model('SalesSnapshot', salesSnapshotSchema, 'salesSnapshots');