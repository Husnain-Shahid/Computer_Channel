const mongoose = require('mongoose');

const loginLogSchema = new mongoose.Schema({
  email: { type: String, required: true },
  status: { type: String, enum: ['SUCCESS', 'FAILED'], required: true },
  ipAddress: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('LoginLog', loginLogSchema, 'loginLogs');