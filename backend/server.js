const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const dns = require('dns');
const mongoose = require('mongoose');

const connectDB = require('./config/db');
const { securityHeaders, createRateLimiter } = require('./middleware/security');

dotenv.config();

// Optional DNS override for environments where MongoDB SRV lookup fails
if (process.env.FORCE_PUBLIC_DNS === 'true') {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
}

connectDB();

const normalizeOrigin = (raw) => {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

const envOrigins = [
  process.env.FRONTEND_URL,
  ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
]
  .map(normalizeOrigin)
  .filter(Boolean);

const PORT = process.env.PORT || 8000;
const isDev = process.env.NODE_ENV !== 'production';

const allowedOrigins = new Set([
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  ...envOrigins,
]);

const isAllowedOrigin = (origin, req) => {
  if (!origin) return true;
  const cleanOrigin = origin.replace(/\/+$/, '');
  if (allowedOrigins.has(cleanOrigin)) return true;

  // Allow same-origin requests (e.g. proxied via CRA dev server or Nginx)
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = req.get('x-forwarded-proto') || req.protocol;
  if (host && (cleanOrigin === `${proto}://${host}` || cleanOrigin === `http://${host}` || cleanOrigin === `https://${host}`)) {
    return true;
  }

  // Allow any localhost/127.0.0.1 port in development
  if (isDev && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin)) {
    return true;
  }

  return false;
};

const corsOptionsDelegate = (req, callback) => {
  const origin = req.headers.origin;
  callback(null, {
    origin: isAllowedOrigin(origin, req),
    credentials: true,
  });
};

const app = express();
app.set('trust proxy', 1);

app.use(securityHeaders);
app.use(cors(corsOptionsDelegate));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Rate limiters
const apiLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 300 });
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many authentication attempts. Please try again shortly.',
});
const aiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: 'AI request limit reached. Please wait a minute before trying again.',
});

app.use('/api', apiLimiter);

// Health check
app.get('/api/health', (req, res) => {
  const dbState = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  res.status(dbState === 'connected' ? 200 : 503).json({
    status: dbState === 'connected' ? 'ok' : 'degraded',
    db: dbState,
    uptime: Math.round(process.uptime()),
  });
});

// Routes
app.use('/api/auth', authLimiter, require('./routes/authRoutes'));
app.use('/api/parties', require('./routes/partyRoutes'));
app.use('/api/promises', require('./routes/promiseRoutes'));
app.use('/api/manifestos', require('./routes/manifestoRoutes'));
app.use('/api/ai', aiLimiter, require('./routes/aiRoutes'));

app.get('/', (req, res) => res.json({ message: 'VaadaTrack API Running' }));

// 404 handler for unknown API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({ message: 'API route not found' });
});

// Error handler
app.use((err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message || 'Server Error';

  if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  } else if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map(e => e.message).join(', ');
  } else if (err.code === 11000) {
    status = 409;
    message = 'Duplicate value already exists';
  }

  if (status >= 500) {
    console.error('[ServerError]', err);
    if (process.env.NODE_ENV === 'production') {
      message = 'Internal server error';
    }
  }

  res.status(status).json({ message });
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
