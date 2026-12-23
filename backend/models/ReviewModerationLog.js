const mongoose = require('mongoose');

const reviewModerationLogSchema = new mongoose.Schema({
  reviewId: { type: String, required: true },
  action: { type: String, enum: ['APPROVED', 'HIDDEN', 'DELETED'], required: true },
  moderatorEmail: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('ReviewModerationLog', reviewModerationLogSchema, 'reviewModerationLogs');