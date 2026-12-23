const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { config } = require('../config/env');
const { sha256 } = require('./password');
const RefreshToken = require('../models/RefreshToken');
const User = require('../models/User');

function parseDurationToMs(durationStr) {
  if (typeof durationStr === 'number') return durationStr * 1000;
  const match = /^(\d+)([smhd])$/.exec(String(durationStr).trim());
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const value = Number(match[1]);
  const unit = match[2];
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000
  };
  return value * multipliers[unit];
}

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role
    },
    config.jwtAccessSecret,
    { expiresIn: config.jwtAccessExpiresIn }
  );
}

function getRefreshExpiresIn(user) {
  return user.role === 'admin' ? config.adminRefreshExpiresIn : config.jwtRefreshExpiresIn;
}

function signRefreshToken(user) {
  const expiresIn = getRefreshExpiresIn(user);
  return jwt.sign(
    {
      sub: String(user._id),
      jti: crypto.randomUUID()
    },
    config.jwtRefreshSecret,
    { expiresIn }
  );
}

function getRefreshCookieOptions(user) {
  const maxAge = user
    ? parseDurationToMs(getRefreshExpiresIn(user))
    : parseDurationToMs(config.jwtRefreshExpiresIn);
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'strict',
    path: '/api/auth',
    maxAge
  };
}

function clearRefreshCookie(res) {
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'strict',
    path: '/api/auth'
  });
}

async function issueSessionTokens(user, res) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const refreshHash = sha256(refreshToken);
  const expiresAt = new Date(Date.now() + parseDurationToMs(getRefreshExpiresIn(user)));

  user.refreshTokenHash = refreshHash;
  await user.save();

  await RefreshToken.create({
    user: user._id,
    tokenHash: refreshHash,
    expiresAt
  });

  res.cookie('refreshToken', refreshToken, getRefreshCookieOptions(user));
  return { accessToken, refreshToken };
}

async function revokeAllUserSessions(userId) {
  const now = new Date();
  await Promise.all([
    User.updateOne({ _id: userId }, { $set: { refreshTokenHash: null } }),
    RefreshToken.updateMany(
      { user: userId, revokedAt: null },
      { $set: { revokedAt: now } }
    )
  ]);
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  getRefreshCookieOptions,
  clearRefreshCookie,
  issueSessionTokens,
  revokeAllUserSessions
};

