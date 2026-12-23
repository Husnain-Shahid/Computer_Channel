const mongoose = require('mongoose');

const shipmentSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  courierName: { type: String, required: true },
  trackingNumber: { type: String, required: true },
  dispatchDate: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Shipment', shipmentSchema, 'shipments');