const mongoose = require('mongoose');

const storeSettingSchema = new mongoose.Schema(
  {
    storeName: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    googleMapsCoordinates: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true }
    },
    openingHours: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    phones: { type: [String], default: [] }
  },
  { timestamps: true }
);

module.exports = mongoose.model('StoreSetting', storeSettingSchema, 'storeSettings');
