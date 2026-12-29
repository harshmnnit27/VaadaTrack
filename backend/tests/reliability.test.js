const {test} = require('node:test');
const assert = require('node:assert/strict');
const { textKey, promiseKey } = require('../services/reliability');
const { candidates, matchesPage } = require('../services/excerpts');
const { catalogue } = require('../services/officialSources');

test('duplicates are scoped to party and election, preserving numbers and languages', () => {
  const row = {party:'A', election:'Goa Assembly', year:2022, title:'Build 20 schools.'};
  assert.equal(promiseKey(row),promiseKey({...row,title:'  BUILD  20 Schools '}));
  for (const edit of [{party:'B'},{year:2023},{election:'Delhi Assembly'},{title:'Build 30 schools'}]) {
    assert.notEqual(promiseKey(row),promiseKey({...row,...edit}));
  }
  assert.equal(textKey('a\n  b'), textKey('A B'));
  assert.notEqual(textKey('किला'),textKey('कला'));
});

test('automatic election mapping requires an approved file and year', () => {
  const entry = {url:'https://sansad.in/uploads/Naga_people_eb8fdcb1c4.pdf',year:'2018'};
  const rows = catalogue([entry,{...entry,year:'2021'},{...entry,url:'https://sansad.in/uploads/other.pdf'}]);
  assert.equal(rows.at(-3).election,'Nagaland Assembly 2018');
  assert.equal(rows.at(-2).election,undefined);
  assert.equal(rows.at(-1).election,undefined);
});

test('extractive candidates retain their source page and exclude prior entries', () => {
  const line = 'We will establish a primary school in every village.';
  const doc = { _id:'D', pdfId:'PDF', party:{_id:'A'},year:2022,election:'State Assembly',rawText:'Preface\f'+line+' '+line };
  const rows = candidates(doc,'Education');
  assert.equal(rows.length,1);
  assert.equal(rows[0].sourcePage,2);
  assert.equal(rows[0].status,'Pending');
  assert.equal(candidates(doc,null,rows).length,0);
  doc.party = 'A';
  assert.equal(matchesPage(doc,rows[0],2),true);
  assert.equal(matchesPage(doc,rows[0],1),false);
  assert.equal(matchesPage(doc,{...rows[0],party:'B'},2),false);
  assert.equal(matchesPage(doc,{...rows[0],description:'Different'},2),false);
});
