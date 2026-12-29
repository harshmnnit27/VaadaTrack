const { SaxesParser } = require('saxes');
const references = require('../data/evidenceSources');

const feeds = [
  { source: 'Press Information Bureau', type: 'announcement', hosts: ['pib.gov.in', 'www.pib.gov.in'],
    url: 'https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3&reg=3' },
  { source: 'The Indian Express', type: 'news', hosts: ['indianexpress.com'],
    url: 'https://indianexpress.com/section/india/feed/' },
];

function parse(xml, feed) {
  const rows = [];
  let item, field;
  const parser = new SaxesParser();
  parser.on('doctype', () => { throw new Error('Unexpected DTD'); });
  parser.on('opentag', ({name}) => {
    if (name === 'item') item = { title:'', link:'', pubDate:'' };
    field = name;
  });
  function append(text) {
    if (item && Object.hasOwn(item,field)) item[field] += text;
  }
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', ({name}) => {
    field = null;
    if (name !== 'item' || !item) return;
    let url;
    try { url = new URL(item.link.trim()); } catch { return; }
    const title = item.title.trim().slice(0,350);
    if (!title || url.protocol !== 'https:' || !feed.hosts.includes(url.host) || url.username || url.password) return;
    const timestamp = Date.parse(item.pubDate);
    rows.push({ title, url:url.href, source:feed.source, type:feed.type,
      date:Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0,10) : undefined });
    item = null;
  });
  parser.write(xml).close();
  if (!rows.length) throw new Error('No feed entries');
  return rows.slice(0,100);
}

async function read(feed) {
  const response = await fetch(feed.url, { redirect:'error', signal:AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Feed unavailable');
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 2000000) throw new Error('Feed too large');
    chunks.push(chunk);
  }
  return parse(Buffer.concat(chunks).toString(), feed);
}

let cache, loading;
async function library() {
  if (cache?.until > Date.now()) return cache;
  if (!loading) loading = Promise.allSettled(feeds.map(read)).then(results => {
    const unavailable = feeds.filter((_,i) => results[i].status === 'rejected').map(f => f.source);
    cache = { until:Date.now() + (unavailable.length ? 60000 : 900000),
      checkedAt:new Date(), unavailable, rows:references.concat(results.flatMap(r => r.value || [])) };
    return cache;
  }).finally(() => { loading = null; });
  return loading;
}

const normalize = text => text.toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const ignored = new Set('will shall each crore lakh government state india indian within under every year years from with this that scheme increase provide'.split(' '));
function match(promise, rows) {
  const text = ' ' + normalize(promise.title + ' ' + promise.description) + ' ';
  const words = new Set(text.split(' ').filter(word => word.length >= 4 && !ignored.has(word)));
  const seen = new Set((promise.evidence || []).map(e => e.url));
  const matches = [];
  for (const { topics, ...row } of rows) {
    if (seen.has(row.url) || (row.date && +row.date.slice(0,4) < promise.year)) continue;
    const terms = topics ? topics.filter(term => text.includes(' ' + term + ' ')) :
      [...new Set(normalize(row.title).split(' ').filter(term => words.has(term)))];
    if (terms.length < (topics ? 1 : 2)) continue;
    seen.add(row.url);
    matches.push({ ...row, terms });
  }
  return matches.sort((a,b) => b.terms.length - a.terms.length).slice(0,8);
}
module.exports = { library, match, parse, feeds };
