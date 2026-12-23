const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { config } = require('../config/env');

const PHONE_REGEX = /^(?:(?:\+92|0)3\d{9}|\+[1-9]\d{7,14})$/;

function normalizePhone(phone) {
  if (typeof phone !== 'string') return '';
  return phone.trim().replace(/[\s\-()]/g, '');
}

function isValidPhone(phone) {
  return PHONE_REGEX.test(normalizePhone(phone));
}

function validatePasswordStrength(password) {
  if (typeof password !== 'string') {
    return 'Password must be a string';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters long';
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return 'Password must not exceed 72 bytes';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must contain at least one uppercase letter';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must contain at least one lowercase letter';
  }
  if (!/\d/.test(password)) {
    return 'Password must contain at least one digit';
  }
  return null;
}

async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, config.bcryptSaltRounds);
}

async function comparePassword(plainPassword, hashedPassword) {
  if (!plainPassword || !hashedPassword) return false;
  return bcrypt.compare(plainPassword, hashedPassword);
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

module.exports = {
  normalizePhone,
  isValidPhone,
  validatePasswordStrength,
  hashPassword,
  comparePassword,
  sha256
};

