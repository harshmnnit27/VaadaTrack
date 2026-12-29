require('dotenv').config();
const mongoose = require('mongoose');
const Manifesto = require('../models/Manifesto');
const Commitment = require('../models/Promise');
const { textKey, promiseKey } = require('../services/reliability');

async function backfill(model, fields, key, filter = {}) {
  await model.init();
  let missing = 0, duplicates = 0;
  const seen = new Set(await model.distinct('contentKey'));
  for await (const doc of model.find({ ...filter, contentKey: { $exists: false } }).select(fields).lean().cursor()) {
    const contentKey = key(doc);
    if (seen.has(contentKey)) { duplicates++; continue; }
    seen.add(contentKey);
    missing++;
    if (process.argv.includes('--apply')) {
      await model.updateOne({ _id: doc._id, contentKey: { $exists: false }, updatedAt: doc.updatedAt },
        { $set: { contentKey } }, { timestamps: false });
    }
  }
  console.log(model.modelName, { missing, duplicates });
}
async function main() {
  await require('../config/db')();
  await backfill(Commitment, 'party year election title updatedAt', promiseKey);
  await backfill(Manifesto, 'rawText updatedAt', d => textKey(d.rawText), { rawText: /\S/, pdfId: null });
}
main().catch(err => { console.error(err.name); process.exitCode = 1; }).finally(() => mongoose.disconnect());
