const mongoose = require('mongoose');

const specTemplateSchema = new mongoose.Schema({
  category: { type: String, required: true, unique: true },
  allowedFields: { type: [String], required: true }
});

module.exports = mongoose.model('SpecTemplate', specTemplateSchema, 'specTemplates');