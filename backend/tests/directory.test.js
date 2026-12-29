const test = require('node:test');
const assert = require('node:assert/strict');
const directory = require('../data/parties');
const { plan } = require('../utils/syncParties');

test('directory records are unique and a repeat sync leaves the database alone', () => {
  assert.equal(new Set(directory.map(p => p.abbreviation)).size, directory.length);
  assert.equal(new Set(directory.map(p => p.name)).size, directory.length);
  assert.equal(directory.filter(p => p.state === 'National').length, 6);
  assert.deepEqual(plan(directory), []);
});

test('existing IDs and stats survive classification changes', () => {
  const bsp = directory.find(p => p.abbreviation === 'BSP');
  const changes = plan([{ ...bsp, _id: 'old', state: 'Uttar Pradesh', totalPromises: 42 }]);
  const existing = changes.filter(c => !c.updateOne.upsert);
  assert.deepEqual(existing, [{ updateOne: { filter: { _id: 'old' }, update: { $set: { state: 'National', states: [] } } } }]);
});

test('ambiguous aliases do not silently merge unrelated parties', () => {
  assert.throws(() => plan([{ name: 'Other', abbreviation: 'SP' }]), /Check existing name/);
});
