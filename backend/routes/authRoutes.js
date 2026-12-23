const express = require('express');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { config } = require('../config/env');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const LoginLog = require('../models/LoginLog');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  isValidPhone,
  normalizePhone,
  validatePasswordStrength,
  sha256
} = require('../utils/password');
const {
  clearRefreshCookie,
  issueSessionTokens,
  revokeAllUserSessions
} = require('../utils/tokens');

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

const strongPasswordSchema = z.string().superRefine((val, ctx) => {
  const err = validatePasswordStrength(val);
  if (err) {
    ctx.addIssue({ code: 'custom', message: err });
  }
});

const phoneSchema = z
  .string()
  .trim()
  .transform((val) => normalizePhone(val))
  .refine((val) => isValidPhone(val), {
    message: 'Please provide a valid Pakistani or international phone number'
  });

const addressSchema = z
  .object({
    street: z.string().trim().min(2).max(200).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    postalCode: z.string().trim().min(2).max(20).optional(),
    country: z.string().trim().min(2).max(100).optional()
  })
  .strict();

const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    email: z.string().trim().toLowerCase().email(),
    phone: phoneSchema,
    password: strongPasswordSchema,
    // Accepted solely to ignore; registration always enforces role: 'customer'
    role: z.any().optional()
  })
  .strict();

const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(1, 'Password is required').max(200)
  })
  .strict();

const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    phone: phoneSchema.optional(),
    gender: z.enum(['Male', 'Female', 'Other', 'Prefer not to say', '']).optional(),
    address: addressSchema.optional()
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update'
  });

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(200),
    newPassword: strongPasswordSchema
  })
  .strict();

async function recordLoginLog(email, status, req) {
  try {
    await LoginLog.create({
      email,
      status,
      ipAddress: req.ip || 'unknown'
    });
  } catch {
    // Non-blocking audit log
  }
}

function createAuthRouter(limiters) {
  const router = express.Router();

  // POST /api/auth/register
  router.post(
    '/register',
    limiters.registerLimiter,
    validate(registerSchema),
    async (req, res, next) => {
      try {
        const { name, email, phone, password } = req.body;

        const existing = await User.findOne({ email });
        if (existing) {
          return res.status(409).json({ error: 'An account with this email already exists' });
        }

        const user = await User.create({
          name,
          email,
          phone,
          password,
          role: 'customer',
          isActive: true
        });

        const { accessToken } = await issueSessionTokens(user, res);

        return res.status(201).json({
          user: {
            id: user._id,
            name: user.name,
            role: user.role
          },
          accessToken
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  // POST /api/auth/login
  router.post(
    '/login',
    limiters.loginLimiter,
    validate(loginSchema),
    async (req, res, next) => {
      try {
        const { email, password } = req.body;

        const user = await User.findOne({ email }).select('+password +refreshTokenHash');
        if (!user) {
          await recordLoginLog(email, 'FAILED', req);
          return res.status(401).json({ error: 'Invalid email or password' });
        }

        if (user.lockUntil && user.lockUntil.getTime() <= Date.now()) {
          user.failedLoginAttempts = 0;
          user.lockUntil = null;
        }

        if (user.isLocked()) {
          await recordLoginLog(email, 'FAILED', req);
          return res.status(423).json({
            error: 'Account is temporarily locked due to too many failed attempts. Please try again in 15 minutes.'
          });
        }

        const passwordMatches = await user.comparePassword(password);
        if (!passwordMatches) {
          user.failedLoginAttempts += 1;
          if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
            user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
          }
          await user.save();
          await recordLoginLog(email, 'FAILED', req);
          return res.status(401).json({ error: 'Invalid email or password' });
        }

        if (!user.isActive) {
          await recordLoginLog(email, 'FAILED', req);
          return res.status(403).json({ error: 'Account is deactivated' });
        }

        user.failedLoginAttempts = 0;
        user.lockUntil = null;
        const { accessToken } = await issueSessionTokens(user, res);
        await recordLoginLog(email, 'SUCCESS', req);

        return res.status(200).json({
          user: {
            id: user._id,
            name: user.name,
            role: user.role
          },
          accessToken
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  // POST /api/auth/refresh
  router.post('/refresh', limiters.refreshLimiter, async (req, res, next) => {
    try {
      const incomingToken = req.cookies?.refreshToken;
      if (!incomingToken || typeof incomingToken !== 'string') {
        clearRefreshCookie(res);
        return res.status(401).json({ error: 'Refresh token missing' });
      }

      let decoded;
      try {
        decoded = jwt.verify(incomingToken, config.jwtRefreshSecret);
      } catch {
        clearRefreshCookie(res);
        return res.status(401).json({ error: 'Invalid or expired refresh token' });
      }

      if (!decoded || !decoded.sub) {
        clearRefreshCookie(res);
        return res.status(401).json({ error: 'Invalid refresh token payload' });
      }

      const incomingHash = sha256(incomingToken);
      const claimedToken = await RefreshToken.findOneAndUpdate(
        { tokenHash: incomingHash, usedAt: null, revokedAt: null },
        { $set: { usedAt: new Date() } },
        { returnDocument: 'after' }
      );

      const user = await User.findById(decoded.sub).select('+refreshTokenHash');
      if (!user || user.isActive === false) {
        if (user) {
          await revokeAllUserSessions(user._id);
        }
        clearRefreshCookie(res);
        return res.status(401).json({ error: 'Account unavailable or deactivated' });
      }

      if (!claimedToken || user.refreshTokenHash !== incomingHash) {
        await revokeAllUserSessions(user._id);
        clearRefreshCookie(res);
        return res.status(401).json({ error: 'Invalid or reused refresh token' });
      }

      const { accessToken } = await issueSessionTokens(user, res);

      return res.status(200).json({
        user: {
          id: user._id,
          name: user.name,
          role: user.role
        },
        accessToken
      });
    } catch (err) {
      return next(err);
    }
  });

  // POST /api/auth/logout
  router.post('/logout', authenticate, async (req, res, next) => {
    try {
      await revokeAllUserSessions(req.user._id);
      clearRefreshCookie(res);
      return res.status(200).json({ message: 'Logged out successfully' });
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/auth/me
  router.get('/me', authenticate, (req, res) => {
    return res.status(200).json({ user: req.user });
  });

  // PUT /api/auth/me
  router.put(
    '/me',
    authenticate,
    validate(updateProfileSchema),
    async (req, res, next) => {
      try {
        const { name, phone, gender, address } = req.body;
        if (name !== undefined) req.user.name = name;
        if (phone !== undefined) req.user.phone = phone;
        if (gender !== undefined) req.user.gender = gender;
        if (address !== undefined) {
          req.user.address = {
            ...(req.user.address ? req.user.address.toObject() : {}),
            ...address
          };
        }
        await req.user.save();
        return res.status(200).json({ user: req.user });
      } catch (err) {
        return next(err);
      }
    }
  );

  // PUT /api/auth/change-password
  router.put(
    '/change-password',
    authenticate,
    validate(changePasswordSchema),
    async (req, res, next) => {
      try {
        const { currentPassword, newPassword } = req.body;

        const user = await User.findById(req.user._id).select('+password');
        if (!user) {
          return res.status(401).json({ error: 'Account not found' });
        }

        const matches = await user.comparePassword(currentPassword);
        if (!matches) {
          return res.status(401).json({ error: 'Current password is incorrect' });
        }

        await RefreshToken.updateMany(
          { user: user._id, revokedAt: null },
          { $set: { revokedAt: new Date() } }
        );

        user.password = newPassword;
        const { accessToken } = await issueSessionTokens(user, res);

        return res.status(200).json({
          message: 'Password updated successfully',
          accessToken
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  return router;
}

module.exports = { createAuthRouter };
