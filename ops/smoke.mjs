import { checkSite } from './check-site.mjs';
import assert from 'node:assert/strict';

const base = 'http://127.0.0.1:' + process.env.WEB_PORT;
const request = (path, options) => fetch(base + path, { signal: AbortSignal.timeout(10000), ...options });
await checkSite(base);
const overview = '/api/promises/stats/overview';
assert.equal((await request(overview)).headers.get('x-cache'), 'MISS');
assert.equal((await request(overview)).headers.get('x-cache'), 'HIT');
let code = '';
for await (const chunk of process.stdin) code += chunk;
assert.ok(/^\d{6}$/.test(code), 'Missing test challenge');
const register = otp => request('/api/auth/register', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ code: otp, name: 'Test reader', email: 'test@example.invalid', password: 'smoke-test-only' }),
});
assert.equal((await register()).status, 400);
const signup = await register(code);
assert.equal(signup.status, 201);
assert.equal((await register(code)).status, 400);
const headers = { Authorization: 'Bearer ' + (await signup.json()).token };
assert.equal((await request('/api/metrics', { headers })).status, 403);
const account = await request('/api/account', { headers });
assert.equal(account.status, 200);
assert.match(account.headers.get('cache-control'), /no-store/);
assert.deepEqual(await account.json(), { bookmarks: [], following: [], notifications: [] });
console.log('Container checks passed');
