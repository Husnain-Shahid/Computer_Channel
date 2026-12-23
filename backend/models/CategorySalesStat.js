const mongoose = require('mongoose');

const categorySalesStatSchema = new mongoose.Schema({
  categoryName: { type: String, required: true, unique: true },
  unitsSold: { type: Number, required: true },
  totalCategoryRevenue: { type: Number, required: true }
});

module.exports = mongoose.model('CategorySalesStat', categorySalesStatSchema, 'categorySalesStats');