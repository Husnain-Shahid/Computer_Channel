const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema({
  userEmail: { type: String, required: true },
  addressLine: { type: String, required: true },
  city: { type: String, required: true },
  postalCode: { type: String, required: true },
  isDefault: { type: Boolean, default: false }
});

module.exports = mongoose.model('Address', addressSchema, 'addresses');