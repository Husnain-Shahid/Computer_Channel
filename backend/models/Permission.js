const mongoose = require('mongoose');

const permissionSchema = new mongoose.Schema({
  roleName: { type: String, required: true },
  allowedActions: { type: [String], required: true }
});

module.exports = mongoose.model('Permission', permissionSchema, 'permissions');