require('dotenv').config();
const mongoose = require('mongoose');
const Party = require('../models/Party');
const Manifesto = require('../models/Manifesto');
const sources = require('../services/officialSources');
const { digest } = require('../services/sansad');
const { processManifesto, storePDF } = require('../controllers/manifestoController');

async function main() {
  if (process.env.FORCE_PUBLIC_DNS === 'true') require('node:dns').setServers(['8.8.8.8','8.8.4.4']);
  await require('../config/db')();
  await Manifesto.init();
  const apply = process.argv.includes('--apply');
  const refresh = process.argv.includes('--refresh');
  const only = process.argv.find(arg => arg.startsWith('--party='))?.slice(8);
  const entries = await sources.list();
  if (!entries.some(e => e.publisher === 'Digital Sansad')) {
    console.warn('Digital Sansad unavailable. Retrying on the next run.');
    process.exitCode = 1;
  }
  for (const entry of entries.filter(e => e.election && (!only || only === e.abbreviation))) {
    const { abbreviation, election, electionType, year, language: ocrLanguage } = entry;
    const tag = abbreviation + ' ' + election;
    try {
      const matches = await Party.find({ abbreviation }).limit(2).select('_id');
      if (matches.length !== 1) throw new Error('Party missing or ambiguous');
      const party = matches[0];
      let old = await Manifesto.findOne({ sourceUrl: entry.url }).sort({ createdAt: -1 }).select('status updatedAt');
      if (old?.status === 'indexed' && refresh) old = null;
      const stalled = old?.status === 'processing' && Date.now() - old.updatedAt.getTime() > 86400000;
      if (old && old.status !== 'failed' && !stalled) { console.log(tag,old.status); continue; }
      if (!apply) { console.log(tag,old ? 'retry' : 'candidate'); continue; }
      let doc = old;
      if (!doc) {
        const { buffer } = await sources.fetchDocument(entry.id);
        if (await Manifesto.exists({ pdfHash: digest(buffer) })) { console.log(tag, 'duplicate'); continue; }
        doc = await storePDF(buffer, { partyId: party._id, entry, election, electionType, year, ocrLanguage,
          filename: new URL(entry.url).pathname.split('/').pop() });
      }
      if (old) {
        const lock = await Manifesto.updateOne({ _id: old._id, updatedAt: old.updatedAt },
          { $set: { status: 'processing', processingNote: '' } });
        if (!lock.modifiedCount) continue;
      }
      await processManifesto(doc._id, false);
      console.log(tag, 'indexed');
    } catch (err) {
      console.error(tag, err.cause?.code || err.message.slice(0,100));
      process.exitCode = 1;
    }
  }
}
main().catch(err => { console.error(err.name); process.exitCode = 1; })
  .finally(async () => { await mongoose.disconnect(); process.exit(process.exitCode || 0); });
