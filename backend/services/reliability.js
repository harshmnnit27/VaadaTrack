const { createHash } = require('node:crypto');

function normalize(text) {
  return String(text || '').normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
}
const fingerprint = value => createHash('sha256').update(value).digest('hex');
const textKey = text => fingerprint(normalize(text));
function promiseKey(p) {
  const title = normalize(p.title).replace(/[.!?।]+$/u, '').trim();
  return fingerprint(JSON.stringify([String(p.party?._id || p.party), Number(p.year), normalize(p.election), title]));
}
module.exports = { textKey, promiseKey };
