const jwt = require('jsonwebtoken');
const { config } = require('../config/env');
const User = require('../models/User');

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    return null;
  }
  return parts[1].trim();
}

async function authenticate(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, config.jwtAccessSecret);
    } catch {
      return res.status(401).json({ error: 'Invalid or expired access token' });
    }

    if (!decoded || !decoded.sub) {
      return res.status(401).json({ error: 'Invalid access token payload' });
    }

    const user = await User.findById(decoded.sub);
    if (!user || user.isActive === false) {
      return res.status(401).json({ error: 'Account unavailable or deactivated' });
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }
    return next();
  };
}

async function optionalAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) return next();

    const decoded = jwt.verify(token, config.jwtAccessSecret);
    if (decoded && decoded.sub) {
      const user = await User.findById(decoded.sub);
      if (user && user.isActive !== false) {
        req.user = user;
      }
    }
  } catch {
    // optionalAuth never fails; ignore invalid/expired tokens
  }
  return next();
}

module.exports = {
  authenticate,
  authorize,
  optionalAuth
};

