require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const { logger } = require('./lib/logger');
const { db } = require('./lib/db');

const app = express();

// ── Security & Middleware ────────────────────────────────────────────────────
app.use(helmet());
app.use(compression());
app.use(cors({
  origin: process.env.FRONTEND_URLS?.split(',') || ['http://localhost:3000'],
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true });
const authLimiter = rateLimit({ windowMs: 15 * 60_000, max: 20 });
app.use('/api/', limiter);
app.use('/api/auth/', authLimiter);

// Request logging
app.use((req, _res, next) => {
  logger.info({ method: req.method, path: req.path, ip: req.ip });
  next();
});

// ── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth',         require('./routes/auth'));
app.use('/api/bots',         require('./routes/bots'));
app.use('/api/deployments',  require('./routes/deployments'));
app.use('/api/env',          require('./routes/env'));
app.use('/api/logs',         require('./routes/logs'));
app.use('/api/metrics',      require('./routes/metrics'));
app.use('/api/billing',      require('./routes/billing'));
app.use('/api/webhooks',     require('./routes/webhooks'));
app.use('/api/alerts',       require('./routes/alerts'));
app.use('/api/admin',        require('./routes/admin'));
app.use('/api/owner',        require('./routes/owner'));
app.use('/webhooks/stripe',  require('./routes/stripe-webhook'));
app.use('/api/health',       require('./routes/health'));

// ── Error Handler ────────────────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  logger.error({ err: err.message, stack: err.stack, path: req.path });
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: status < 500 ? err.message : 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// ── Start ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 4000;
app.listen(PORT, async () => {
  await db.connect();
  logger.info(`BotForge API running on port ${PORT}`);
});

module.exports = app;
