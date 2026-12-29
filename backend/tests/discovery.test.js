const test = require('node:test');
const assert = require('node:assert/strict');
const { deadline, validDate } = require('../services/deadline');
const { parse, feeds, match } = require('../services/discovery');
const references = require('../data/evidenceSources');

test('deadlines use end of day in India, respecting confirmed dates and closed outcomes', () => {
  const p = { title:'Build houses by 2022', description:'', status:'Pending' };
  const now = Date.parse('2022-12-31T18:30:00Z');
  assert.equal(deadline(p,now-1).elapsed,false);
  assert.equal(deadline(p,now).needsReview,true);
  assert.equal(deadline({...p,status:'Fulfilled'},now).needsReview,false);
  assert.equal(deadline({...p,dueDate:'2023-01-31'},now).inferred,false);
  assert.equal(deadline({title:'Act within 100 days'}).needsDate,true);
  assert.equal(deadline({title:'Target by 2024-25'}),null);
  assert.ok(!validDate('2023-02-29'));
  assert.ok(validDate('2024-02-29'));
});

test('only HTTPS feed links from fixed publishers are available for review', () => {
  const item = url => '<item><title><![CDATA[National farmer income report]]></title><link>'+url+'</link></item>';
  const rows=parse('<rss>'+item('https://pib.gov.in/doc')+item('https://pib.gov.in.fake.example/doc')+item('http://pib.gov.in/doc')+'</rss>',feeds[0]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].type,'announcement');
  assert.throws(()=>parse('<!DOCTYPE rss><rss/>',feeds[0]));
  assert.throws(()=>parse('<html/>',feeds[1]));
});

test('topic matching leaves already attached sources out and rejects weak matches', () => {
  const p={title:'Build 2 crore houses under PMAY',year:2019,description:'Rural housing'};
  const hits=match(p,references);
  assert.deepEqual(hits.map(row=>row.type),['scheme']);
  assert.equal(match({...p,evidence:hits},references).length,0);
  const news={title:'Housing policy',url:'https://example.org'};
  assert.equal(match(p,[news]).length,0);
  assert.equal(match(p,[{...news,title:'Rural housing programme'}]).length,1);
  assert.equal(match(p,[{...news,title:'Rural housing programme',date:'2018-12-31'}]).length,0);
});
