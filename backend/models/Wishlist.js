const mongoose = require('mongoose');

const wishlistSchema = new mongoose.Schema({
  userEmail: { type: String, required: true },
  productName: { type: String, required: true },
  addedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Wishlist', wishlistSchema, 'wishlists');