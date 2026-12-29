import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

function parseOrigin(origin) {
  const site = new URL(origin);
  assert.ok(site.protocol === 'https:' || (site.protocol === 'http:' &&
    ['localhost','127.0.0.1','[::1]'].includes(site.hostname)), 'Use HTTPS or loopback HTTP');
  assert.ok(site.href === site.origin + '/', 'Provide only the site origin');

  return site;
}

export async function checkSite(origin, request = fetch, apiOrigin = origin) {
  const site = parseOrigin(origin);
  const api = parseOrigin(apiOrigin);
  async function get(path, status = 200) {
    const crossOrigin = path.startsWith('/api/') && api.origin !== site.origin;
    const url = new URL(path, crossOrigin ? api : site);
    assert.ok(url.origin === (crossOrigin ? api.origin : site.origin), 'Unexpected asset origin');
    const response = await request(url, {
      redirect:'manual', signal:AbortSignal.timeout(crossOrigin ? 65000 : 15000),
      headers:crossOrigin ? { Origin:site.origin } : {},
    });
    if (crossOrigin) assert.equal(response.headers.get('access-control-allow-origin'), site.origin, path + ' browser origin');
    assert.equal(response.status, status, path + ' HTTP status');
    return response;
  }
  const html = await get('/account');
  assert.match(html.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
  const page = await html.text();
  assert.match(page, /href="\/manifest.webmanifest"/);
  const script = page.match(/src="(\/static\/js\/main\.[a-z0-9]+\.js)"/)?.[1];
  assert.ok(script, 'Missing main JS bundle');
  const asset = await get(script);
  assert.match(asset.headers.get('cache-control') || '', /immutable/);
  assert.match(asset.headers.get('content-type') || '', /javascript/);
  await asset.body?.cancel();
  await get('/static/missing.js',404);

  const manifest = await (await get('/manifest.webmanifest')).json();
  assert.equal(manifest.start_url, '/');
  for (const path of ['/icon-192.png','/icon-512.png','/maskable-512.png']) {
    assert.ok(manifest.icons.some(icon => icon.src === path), 'Missing manifest icon ' + path);
    assert.match((await get(path)).headers.get('content-type') || '', /^image\/png/);
  }
  for (const path of ['/sw.js','/offline.js','/offline.html']) {
    const file = await get(path);
    assert.match(file.headers.get('content-type') || '', path.endsWith('.js') ? /javascript/ : /text\/html/);
    assert.match(file.headers.get('cache-control') || '', /no-cache|no-store/);
  }
  assert.equal((await (await get('/api/live')).json()).status, 'alive');
  const health = await (await get('/api/health')).json();
  assert.equal(health.status, 'ok');
  assert.equal(health.db, 'connected');
  await get('/api/account',401);
  await get('/api/metrics',401);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await checkSite(process.argv[2], fetch, process.argv[3]);
    console.log('Site, offline assets, database readiness and private route checks passed.');
  } catch (error) {
    console.error('Site check failed.', error.code === 'ERR_ASSERTION' ? error.message : 'Check the origin, connection and response formats.');
    process.exitCode = 1;
  }
}
