const xss = require('xss');
const { config } = require('../config/env');

const PASSWORD_KEYS = new Set(['password', 'currentPassword', 'newPassword']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isUnsafeKey(key) {
  return (
    typeof key === 'string' &&
    (key.startsWith('$') || key.includes('.') || FORBIDDEN_KEYS.has(key))
  );
}

function sanitizeValue(value, currentKey = '') {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    if (PASSWORD_KEYS.has(currentKey)) {
      return value;
    }
    return xss(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, currentKey));
  }

  if (typeof value === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (isUnsafeKey(key)) {
        continue;
      }
      clean[key] = sanitizeValue(val, key);
    }
    return clean;
  }

  return value;
}

function sanitizeInputs(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeValue(req.params);
  }
  if (req.query && typeof req.query === 'object') {
    const cleanQuery = sanitizeValue(req.query);
    Object.defineProperty(req, 'query', {
      value: cleanQuery,
      writable: true,
      enumerable: true,
      configurable: true
    });
  }
  return next();
}

function enforceHttpsInProduction(req, res, next) {
  if (!config.isProduction) {
    return next();
  }
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (req.secure || forwardedProto === 'https') {
    return next();
  }
  const host = req.headers.host;
  if (!host) {
    return res.status(403).json({ error: 'HTTPS is required' });
  }
  return res.redirect(301, `https://${host}${req.originalUrl}`);
}

module.exports = {
  sanitizeValue,
  sanitizeInputs,
  enforceHttpsInProduction
};

