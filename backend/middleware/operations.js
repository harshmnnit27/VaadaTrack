const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');

// Only these two exact public, unfiltered URLs can populate the cache.
const publicPaths = new Set(['/api/parties', '/api/promises/stats/overview']);

function operations({ log = true, ttl = 30000 } = {}) {
  const cache = new Map();
  let revision = 0;
  const stats = { requests: 0, errors: 0, limited: 0, hits: 0, misses: 0, active: 0 };
  const middleware = (req, res, next) => {
    const start = performance.now();
    const id = randomUUID();
    const url = req.originalUrl;
    const write = !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      /^\/api\/(parties|promises|ai\/review-recommendation)(\/|\?|$)/i.test(url);
    stats.active++;
    res.set('X-Request-ID', id);
    res.set('Cache-Control', 'private, no-store');
    res.once('close', () => {
      stats.active--;
      stats.requests++;
      if (write && res.statusCode < 400) {
        revision++;
        cache.clear();
      }
      if (res.statusCode >= 500) stats.errors++;
      if (res.statusCode === 429) stats.limited++;
      if (log && !['/api/live', '/api/health'].includes(url)) {
        // Never record query strings, authorization headers, bodies or account IDs.
        console.log(JSON.stringify({
          event: 'http', id, method: req.method, route: req.route?.path || 'unmatched',
          status: res.writableFinished ? res.statusCode : 499,
          ms: Math.round(performance.now() - start),
        }));
      }
    });
    next();
  };

  const cached = (req, res, next) => {
    const key = req.originalUrl;
    if (req.method !== 'GET' || !publicPaths.has(key)) return next();
    const entry = cache.get(key);
    if (entry && entry.until > performance.now()) {
      stats.hits++;
      res.set('X-Cache', 'HIT');
      return res.type('json').send(entry.body);
    }
    stats.misses++;
    res.set('X-Cache', 'MISS');
    const generation = revision;
    const json = res.json.bind(res);
    res.json = value => {
      if (res.statusCode === 200 && generation === revision) {
        const body = JSON.stringify(value);
        if (Buffer.byteLength(body) <= 1024 * 1024) {
          cache.set(key, { body, until: performance.now() + ttl });
        }
      }
      return json(value);
    };
    next();
  };
  function snapshot() {
    return { ...stats, uptime: Math.floor(process.uptime()), rssMB: Math.round(process.memoryUsage().rss / 1048576) };
  }
  return { middleware, cached, snapshot };
}

module.exports = operations;
