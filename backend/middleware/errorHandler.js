const { config } = require('../config/env');

function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Route not found' });
}

function errorHandler(err, req, res, _next) {
  if (res.headersSent) {
    return;
  }

  if (err && err.isOperational && err.statusCode) {
    return res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {})
    });
  }

  if (err && err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid resource ID' });
  }

  if (err && err.code === 11000) {
    return res.status(409).json({ error: 'Duplicate value conflict' });
  }

  if (err && err.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({
      path: e.path,
      message: e.message
    }));
    return res.status(400).json({ error: 'Validation failed', details });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }

  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload too large' });
  }

  if (err && typeof err.message === 'string' && err.message.startsWith('CORS:')) {
    return res.status(403).json({ error: 'Origin not allowed by CORS' });
  }

  if (!config.isProduction && config.nodeEnv !== 'test') {
    console.error(`[Error] ${req.method} ${req.originalUrl}:`, err.message);
  }

  return res.status(500).json({
    error: config.isProduction ? 'Internal server error' : (err.message || 'Internal server error')
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};

