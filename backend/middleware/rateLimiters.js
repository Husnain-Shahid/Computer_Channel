const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { config } = require('../config/env');

function getClientIp(req) {
  return ipKeyGenerator(req.ip || '127.0.0.1');
}

function createRateLimiters() {
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => {
      const ip = getClientIp(req);
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      return `${ip}:${email}`;
    },
    handler: (_req, res) => {
      res.status(429).json({
        error: 'Too many login attempts. Please try again in 15 minutes.'
      });
    }
  });

  const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: config.nodeEnv === 'development' ? 50 : 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => getClientIp(req),
    handler: (_req, res) => {
      res.status(429).json({
        error: 'Too many registration attempts from this IP. Please try again in an hour.'
      });
    }
  });

  const refreshLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.nodeEnv === 'development' ? 300 : 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => getClientIp(req),
    handler: (_req, res) => {
      res.status(429).json({
        error: 'Too many token refresh requests. Please try again later.'
      });
    }
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.nodeEnv === 'development' ? 2000 : 100,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => getClientIp(req),
    skip: (req) =>
      req.path === '/auth/login' ||
      req.path === '/auth/register' ||
      req.path === '/auth/refresh',
    handler: (_req, res) => {
      res.status(429).json({
        error: 'Too many requests. Please try again later.'
      });
    }
  });

  return {
    loginLimiter,
    registerLimiter,
    refreshLimiter,
    apiLimiter
  };
}

module.exports = { createRateLimiters };

