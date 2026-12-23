const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipientEmail: { type: String, trim: true, default: '' },
    targetRole: { type: String, enum: ['admin', 'customer'], default: 'admin' },
    type: { type: String, enum: ['LOW_STOCK', 'NEW_ORDER', 'GENERAL'], default: 'GENERAL' },
    message: { type: String, required: true, trim: true },
    relatedId: { type: String, default: '' },
    isRead: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema, 'notifications');
