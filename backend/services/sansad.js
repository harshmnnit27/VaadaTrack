const { createHash } = require('node:crypto');

const catalogueURL = 'https://sansad.in/ls/library/manifestos';
const maxBytes = 64 * 1024 * 1024;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
let cached;
let loading;

function parseCatalogue(html) {
  const payload = html.match(/<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  const tabs = JSON.parse(payload?.[1] || '{}').props?.pageProps?.manifestosData;
  const entries = new Map();
  for (const tab of tabs || []) {
    if (!tab.attributes?.isActive) continue;
    for (const group of tab.attributes.documents || []) {
      for (const item of group.content || []) {
        if (typeof item.url !== 'string' || !/^\/uploads\/[a-z0-9_-][a-z0-9_.-]*\.pdf(?:\?updated_at=[0-9TZ:.+-]+)?$/i.test(item.url)) continue;
        const url = new URL(item.url, catalogueURL).href;
        const id = digest(url);
        entries.set(id, {
          id, url, party: group.heading.trim(), label: item.name.trim(),
          year: item.name.match(/(?:19|20)\d\d/)?.[0] || '',
          language: /hindi/i.test(item.name) ? 'hin' : /telgu|telugu/i.test(item.name + group.heading) ? 'tel' :
            /tamil/i.test(item.name + group.heading) ? 'tam' : 'eng',
        });
      }
    }
  }
  if (!entries.size) throw new Error('Catalogue unavailable');
  return [...entries.values()];
}

async function download(url, limit) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(90000) });
  if (!response.ok || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw new Error('Source unavailable or too large');
  }
  const parts = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    if (size > limit) throw new Error('Source too large');
    parts.push(part);
  }
  return Buffer.concat(parts, size);
}

async function catalogue() {
  if (cached?.until > Date.now()) return cached.entries;
  if (!loading) {
    loading = download(catalogueURL, 4 * 1024 * 1024).then(bytes => {
      const entries = parseCatalogue(bytes.toString());
      cached = { entries, until: Date.now() + 15 * 60000 };
      return entries;
    }).finally(() => { loading = null; });
  }
  return loading;
}

// Clients supply a catalogue ID only. Never fetch a client-supplied URL.
async function fetchDocument(id) {
  const entry = (await catalogue()).find(item => item.id === id);
  if (!entry) throw Object.assign(new Error('Select a current Digital Sansad entry.'), { status: 400 });
  const buffer = await download(entry.url, maxBytes);
  return { entry, buffer };
}

module.exports = { downloadPDF: url => download(url, maxBytes), catalogue, parseCatalogue, fetchDocument, digest };
