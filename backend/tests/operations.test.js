const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { runtime, allowOrigin } = require('../config/runtime');
const operations = require('../middleware/operations');
const { literal } = require('../middleware/security');
const queue = require('../services/indexQueue');

const env = {
  NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32), MONGODB_URI: 'mongodb://db/app',
  GROQ_API_KEY: 'fixture', FRONTEND_URL: 'https://example.org/',
};

test('production config validates secrets, origins and proxy counts', () => {
  const config = runtime(env);
  assert.equal(config.hops, 0);
  assert.ok(allowOrigin(config, 'https://example.org'));
  assert.equal(allowOrigin(config, 'http://localhost:3000'), false);
  assert.throws(() => runtime({ ...env, JWT_SECRET: 'short' }));
  assert.throws(() => runtime({ ...env, GROQ_API_KEY: '' }));
  assert.throws(() => runtime({ ...env, TRUST_PROXY_HOPS: '-1' }));
  assert.throws(() => runtime({ ...env, FRONTEND_URL: 'https://*.example.org' }));
});

function request(ops, path, method = 'GET', status = 200) {
  const req = { originalUrl: path, method };
  const res = Object.assign(new EventEmitter(), {
    statusCode: status, headers: {},
    set(k, v) { this.headers[k] = v; },
    json(value) { this.value = value; },
    type() { return this; },
    send(body) { this.value = JSON.parse(body); },
  });
  ops.middleware(req, res, () => ops.cached(req, res, () => {}));
  return res;
}

test('cache only serves exact public reads and expires after writes', () => {
  const ops = operations({ log: false });
  const path = '/api/promises/stats/overview';
  const first = request(ops, path);
  first.json({ total: 1 });
  first.emit('close');
  assert.deepEqual(request(ops, path).value, { total: 1 });
  for (const url of ['/api/account', '/api/promises/123', '/api/parties?state=Delhi', '/api/promises?review=pending']) {
    const res = request(ops, url);
    res.json({ private: true });
    assert.equal(res.headers['Cache-Control'], 'private, no-store');
    assert.equal(request(ops, url).value, undefined);
  }
  request(ops, '/api/ai/review-recommendation', 'POST').emit('close');
  assert.equal(request(ops, path).headers['X-Cache'], 'MISS');
  assert.equal(ops.snapshot().hits, 1);
});

test('stale requests, expired entries and server errors cannot populate fresh cache entries', () => {
  const ops = operations({ log: false });
  const path = '/api/parties';
  const old = request(ops, path);
  request(ops, '/api/parties/1', 'PUT').emit('close');
  old.json(['stale']);
  const err = request(ops, path, 'GET', 500);
  err.json({ message: 'unavailable' });
  err.emit('close');
  assert.equal(request(ops, path).value, undefined);
  assert.equal(ops.snapshot().errors, 1);
  const expired = operations({ log: false, ttl: 0 });
  request(expired, path).json([]);
  assert.equal(request(expired, path).value, undefined);
});

test('search terms with punctuation are treated literally', () => {
  const text = 'C++ (2024) [district]';
  assert.ok(new RegExp(literal(text)).test(text));
  assert.equal(new RegExp(literal('1.5')).test('125'), false);
});

test('index jobs run sequentially and drain before shutdown', async () => {
  const order = [];
  queue.enqueue(async () => { await Promise.resolve(); order.push('first'); });
  queue.enqueue(async () => { order.push('second'); });
  assert.equal(queue.stats().pending, 2);
  await queue.drain();
  assert.deepEqual(order, ['first', 'second']);
  assert.equal(queue.stats().pending, 0);
});
