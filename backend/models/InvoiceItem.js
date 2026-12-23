const mongoose = require('mongoose');

const invoiceItemSchema = new mongoose.Schema({
  invoiceNumber: { type: String, required: true },
  productName: { type: String, required: true },
  qty: { type: Number, required: true },
  subtotal: { type: Number, required: true }
});

module.exports = mongoose.model('InvoiceItem', invoiceItemSchema, 'invoiceItems');