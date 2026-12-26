const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const swaggerUi = require('swagger-ui-express');
const openapiSpec = require('./docs/openapi.json');
const { config } = require('./config/env');
const { createRateLimiters } = require('./middleware/rateLimiters');
const { sanitizeInputs, enforceHttpsInProduction } = require('./middleware/security');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { createAuthRouter } = require('./routes/authRoutes');
const publicRoutes = require('./routes/publicRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const invoiceRoutes = require('./routes/invoiceRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const adminRoutes = require('./routes/adminRoutes');
const wishlistRoutes = require('./routes/wishlistRoutes');
const saleRoutes = require('./routes/saleRoutes');
const adminSaleRoutes = require('./routes/adminSaleRoutes');
const adminOfferRoutes = require('./routes/adminOfferRoutes');

function createApp() {
  const app = express();
  const limiters = createRateLimiters();
  const allowedOrigins = new Set([config.clientUrl]);
  if (config.nodeEnv === 'development' && config.devClientUrl) {
    allowedOrigins.add(config.devClientUrl);
  }

  if (config.isProduction) {
    app.set('trust proxy', 1);
  }

  app.use(enforceHttpsInProduction);
  app.use('/api/docs.json', (_req, res) => res.json(openapiSpec));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error('CORS: Origin not allowed'));
      },
      credentials: true
    })
  );
  app.use(cookieParser());

  // Auth routes use strict 10kb JSON body limit and never log bodies
  app.use(
    '/api/auth',
    express.json({ limit: '10kb' }),
    sanitizeInputs,
    createAuthRouter(limiters)
  );

  // General API middleware (100 req / 15 min per IP, NoSQL + XSS sanitization)
  app.use(
    '/api',
    express.json({ limit: '100kb' }),
    sanitizeInputs,
    limiters.apiLimiter
  );

  // Public & authenticated API routes (Section 7)
  app.use('/api', publicRoutes);
  app.use('/api/sales', saleRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/invoices', invoiceRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/wishlist', wishlistRoutes);
  app.use('/api/admin/shop', require('./routes/shopRoutes'));
  app.use('/api/admin', adminRoutes);
  app.use('/api/admin/sales', adminSaleRoutes);
  app.use('/api/admin/offers', adminOfferRoutes);

  // Health check
  app.get('/', (_req, res) => {
    res.json({ status: 'ok', service: 'Computer Channel API' });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
