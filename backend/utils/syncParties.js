const mongoose = require('mongoose');
const Party = require('../models/Party');
const directory = require('../data/parties');

const normalize = value => value.toLowerCase().replace(/[^a-z0-9]/g, '');

function plan(existing) {
  const writes = [];
  for (const row of directory) {
    const matches = existing.filter(p => normalize(p.name) === normalize(row.name) ||
      normalize(p.abbreviation) === normalize(row.abbreviation));
    if (matches.length > 1) throw new Error('Ambiguous party match for ' + row.abbreviation);
    const party = matches[0];
    if (!party) {
      writes.push({ updateOne: {
        filter: { name: row.name }, update: { $setOnInsert: row }, upsert: true,
      } });
      continue;
    }
    if (normalize(party.name) !== normalize(row.name)) {
      throw new Error('Check existing name for ' + row.abbreviation + ' before syncing');
    }
    if (party.state !== row.state || JSON.stringify(party.states || []) !== JSON.stringify(row.states)) {
      writes.push({ updateOne: {
        filter: { _id: party._id },
        update: { $set: { state: row.state, states: row.states } },
      } });
    }
  }
  return writes;
}

async function sync() {
  const existing = await Party.find().select('name abbreviation state states').lean();
  const writes = plan(existing);
  const additions = writes.filter(w => w.updateOne.upsert).length;
  console.log({ existing: existing.length, additions, classificationUpdates: writes.length - additions });
  if (process.argv.includes('--apply') && writes.length) {
    await Party.bulkWrite(writes);
    console.log('Remaining changes:', plan(await Party.find().lean()).length);
  }
}

if (require.main === module) {
  require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
  mongoose.connect(process.env.MONGODB_URI).then(sync).catch(err => {
    console.error('Directory sync failed:', err.name, err.code || '');
    process.exitCode = 1;
  }).finally(() => mongoose.disconnect());
}
module.exports = { plan };
