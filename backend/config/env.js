const path = require('path');
const dotenv = require('dotenv');

if (process.env.SKIP_DOTENV !== 'true') {
  dotenv.config({
    path: process.env.DOTENV_CONFIG_PATH || path.resolve(__dirname, '../.env'),
    quiet: true
  });
}

const REQUIRED_SERVER_VARS = [
  'MONGODB_URI',
  'CLIENT_URL',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET'
];

const VALID_NODE_ENVS = ['development', 'production', 'test'];

function validateEnv(source = process.env, { exitOnError = true } = {}) {
  const errors = [];

  for (const key of REQUIRED_SERVER_VARS) {
    const val = source[key];
    if (typeof val !== 'string' || val.trim() === '') {
      errors.push(`Missing required environment variable: ${key}`);
    }
  }

  const nodeEnv = (source.NODE_ENV || 'development').trim();
  if (!VALID_NODE_ENVS.includes(nodeEnv)) {
    errors.push(`NODE_ENV must be one of: ${VALID_NODE_ENVS.join(', ')}`);
  }

  const rawPort = source.PORT !== undefined && source.PORT !== '' ? source.PORT : '5000';
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push('PORT must be an integer between 1 and 65535');
  }

  const rawSalt = source.BCRYPT_SALT_ROUNDS !== undefined && source.BCRYPT_SALT_ROUNDS !== ''
    ? source.BCRYPT_SALT_ROUNDS
    : '12';
  const bcryptSaltRounds = Number(rawSalt);
  if (!Number.isInteger(bcryptSaltRounds) || bcryptSaltRounds < 12 || bcryptSaltRounds > 15) {
    errors.push('BCRYPT_SALT_ROUNDS must be an integer between 12 and 15');
  }

  const accessSecret = source.JWT_ACCESS_SECRET || '';
  const refreshSecret = source.JWT_REFRESH_SECRET || '';
  if (accessSecret && accessSecret.length < 64) {
    errors.push('JWT_ACCESS_SECRET must be at least 64 characters long');
  }
  if (refreshSecret && refreshSecret.length < 64) {
    errors.push('JWT_REFRESH_SECRET must be at least 64 characters long');
  }
  if (accessSecret && refreshSecret && accessSecret === refreshSecret) {
    errors.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different');
  }

  if (errors.length > 0) {
    const message = `[Config Error] Invalid environment configuration:\n - ${errors.join('\n - ')}`;
    if (exitOnError) {
      console.error(message);
      process.exit(1);
    }
    throw new Error(message);
  }

  return Object.freeze({
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port,
    clientUrl: source.CLIENT_URL.trim(),
    devClientUrl: source.DEV_CLIENT_URL?.trim(),
    mongodbUri: source.MONGODB_URI.trim(),
    jwtAccessSecret: accessSecret,
    jwtRefreshSecret: refreshSecret,
    jwtAccessExpiresIn: (source.JWT_ACCESS_EXPIRES_IN || '15m').trim(),
    jwtRefreshExpiresIn: (source.JWT_REFRESH_EXPIRES_IN || '7d').trim(),
    adminRefreshExpiresIn: (source.ADMIN_REFRESH_EXPIRES_IN || '1d').trim(),
    bcryptSaltRounds,
    cloudinary: Object.freeze({
      cloudName: source.CLOUDINARY_CLOUD_NAME.trim(),
      apiKey: source.CLOUDINARY_API_KEY.trim(),
      apiSecret: source.CLOUDINARY_API_SECRET.trim()
    })
  });
}

function getAdminSeedConfig(source = process.env) {
  const missing = ['ADMIN_NAME', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'].filter(
    (key) => typeof source[key] !== 'string' || source[key].trim() === ''
  );
  if (missing.length > 0) {
    throw new Error(`Missing required admin seed environment variable(s): ${missing.join(', ')}`);
  }
  return {
    name: source.ADMIN_NAME.trim(),
    email: source.ADMIN_EMAIL.trim().toLowerCase(),
    password: source.ADMIN_PASSWORD
  };
}

const config = validateEnv(process.env, { exitOnError: true });

module.exports = {
  config,
  validateEnv,
  getAdminSeedConfig
};

