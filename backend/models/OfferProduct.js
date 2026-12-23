const mongoose = require('mongoose');

const offerProductSchema = new mongoose.Schema({
  offerTitle: { type: String, required: true },
  productName: { type: String, required: true }
});

module.exports = mongoose.model('OfferProduct', offerProductSchema, 'offerProducts');