import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSite } from './check-site.mjs';

test('deployment probe only accepts secure origins and local HTTP', async () => {
  for (const origin of ['http://example.org','https://user@example.org','https://example.org/path']) {
    await assert.rejects(checkSite(origin, () => { throw Error('network'); }), {code:'ERR_ASSERTION'});
  }
});

test('deployment probe detects broken routing, cached workers, outages and public account access', async () => {
  const site = 'https://tracker.example.org';
  const pages = {
    '/account': ['<link href="/manifest.webmanifest"><script src="/static/js/main.ab12.js"></script>',
      {'content-security-policy':"frame-ancestors 'none'"}],
    '/static/js/main.ab12.js': ['bundle',{'content-type':'application/javascript','cache-control':'immutable'}],
    '/static/missing.js': ['',{},404],
    '/manifest.webmanifest': [JSON.stringify({start_url:'/',icons:['icon-192','icon-512','maskable-512'].map(name=>({src:'/'+name+'.png'}))})],
    '/api/live': ['{"status":"alive"}'],
    '/api/health': ['{"status":"ok","db":"connected"}'],
    '/api/account': ['',{},401],
    '/api/metrics': ['',{},401],
  };
  const probe = (overrides, api = site, allow = site) => checkSite(site, async (url, options) => {
    const backend = url.pathname.startsWith('/api/');
    assert.equal(url.origin,backend ? api : site);
    if (backend && api !== site) assert.equal(options.headers.Origin,site);
    assert.equal(options.redirect,'manual');
    const path = url.pathname;
    const [body,headers,status] = overrides[path] || pages[path] || ['asset',{
      'content-type':path.endsWith('.png') ? 'image/png' : path.endsWith('.js') ? 'application/javascript' : 'text/html',
      'cache-control':'no-cache',
    }];
    return new Response(body,{headers:{...headers,'access-control-allow-origin':allow},status});
  }, api);
  await probe({});
  await probe({}, 'https://backend.example.org');
  await assert.rejects(probe({}, 'https://backend.example.org', 'https://other.example.org'), {code:'ERR_ASSERTION'});
  for (const overrides of [
    {'/static/missing.js':['html']}, {'/sw.js':['worker',{'content-type':'application/javascript','cache-control':'immutable'}]},
    {'/api/health':['',{},503]}, {'/api/account':['public']},
  ]) await assert.rejects(probe(overrides), {code:'ERR_ASSERTION'});
});
