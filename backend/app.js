const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { protect, adminOnly } = require('./middleware/auth');
const operations = require('./middleware/operations');
const { securityHeaders, createRateLimiter } = require('./middleware/security');
const { allowOrigin } = require('./config/runtime');
const indexQueue = require('./services/indexQueue');

module.exports = function createApp(config) {
  const app = express();
  const ops = operations({ log: config.production });
  app.set('trust proxy', config.hops);
  app.set('query parser', 'simple');
  app.use(securityHeaders, ops.middleware);
  app.use(cors({ origin: (origin, done) => done(null, allowOrigin(config, origin)) }));

  app.get('/api/live', (req, res) => res.json({ status: 'alive' }));
  app.get('/api/health', (req, res) => {
    const connected = mongoose.connection.readyState === 1;
    const ready = connected && !app.locals.draining;
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ok' : 'degraded', db: connected ? 'connected' : 'disconnected',
      uptime: Math.round(process.uptime()),
    });
  });

  const limiter = (max, minutes) => createRateLimiter({ windowMs: minutes * 60000, max });
  app.use('/api', limiter(300, 15));
  app.use(['/api/auth/login', '/api/auth/register', '/api/auth/forgot-password', '/api/auth/reset-password'], limiter(30, 15));
  app.use('/api/ai', limiter(20, 1));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use((req, res, next) => {
    if (Object.values(req.query).some(value => typeof value !== 'string' || value.length > 512)) {
      return res.status(400).json({ message: 'Invalid query parameters' });
    }
    next();
  });
  app.use(ops.cached);
  app.get('/api/metrics', protect, adminOnly, (req, res) => {
    res.json({ ...ops.snapshot(), indexing: indexQueue.stats() });
  });
  app.use('/api/account', require('./routes/accountRoutes'));
  app.use('/api/auth', require('./routes/authRoutes'));
  app.use('/api/parties', require('./routes/partyRoutes'));
  app.use('/api/promises', require('./routes/promiseRoutes'));
  app.use('/api/manifestos', require('./routes/manifestoRoutes'));
  app.use('/api/ai', require('./routes/aiRoutes'));
  app.get('/', (req, res) => res.json({ message: 'VaadaTrack API Running' }));
  app.use((req, res) => res.status(404).json({ message: 'API route not found' }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    let status = Number.isInteger(err.status) && err.status >= 400 && err.status <= 599 ? err.status : 500;
    let message = err.message;
    if (err.name === 'VersionError' || err.code === 11000) {
      status = 409;
      message = err.keyPattern?.contentKey || err.keyPattern?.pdfHash
        ? 'This document or promise is already recorded. Check the existing entry.'
        : 'Record changed or already exists. Refresh and try again.';
    } else if (['CastError', 'ValidationError', 'MulterError'].includes(err.name) || err.type === 'entity.parse.failed') {
      status = 400;
      message = 'Invalid request data';
    } else if (err.headers && err.status) {
      status = 502;
      message = 'AI provider unavailable';
    }
    if (status >= 500) {
      console.error(JSON.stringify({ event: 'request_error', id: res.get('X-Request-ID'), status, type: err.name }));
      message = 'Service unavailable. Please try again.';
    }
    res.status(status).json({ message, requestId: res.get('X-Request-ID') });
  });
  return app;
};
