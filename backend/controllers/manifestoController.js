const { literal } = require('../middleware/security');
const sources = require('../services/officialSources');
const sansad = require('../services/sansad');
const Party = require('../models/Party');
const indexQueue = require('../services/indexQueue');
const Manifesto = require('../models/Manifesto');
const aiService = require('../services/aiService');
const ragService = require('../services/ragService');
const pdfSource = require('../services/pdfSource');
const { pipeline } = require('node:stream/promises');
const { isValidPdfBuffer } = require('../middleware/upload');

// Older imports can say "indexed" even when the source was entirely blank.
// Check source availability only for broken indexes, without loading embeddings.
async function checkIndexes(rows) {
  const ids = rows.filter(row => row.status === 'indexed').map(row => row._id);
  if (!ids.length) return rows;
  const broken = await Manifesto.find({
    _id: { $in: ids }, status: 'indexed', 'chunks.text': { $not: /\S/ },
  }).select('_id rawText pdfId').lean();
  const missing = new Map(broken.map(row => [String(row._id), !row.pdfId && !row.rawText?.trim()]));
  return rows.map(row => {
    const needsSource = missing.get(String(row._id));
    if (needsSource === undefined) return row;
    return { ...row.toObject(), status: 'failed', summary: '', needsSource,
      processingNote: needsSource ? 'No readable source text or PDF is available.' : 'No searchable passages. Reindexing is required.' };
  });
}

// GET /api/manifestos

const getManifestos = async (req, res) => {
  const { party, year, election } = req.query;
  const filter = {};
  if (party) filter.party = party;
  if (year) filter.year = parseInt(year);
  if (election) filter.election = { $regex: literal(election), $options: 'i' };

  const manifestos = await Manifesto.find(filter)
    .populate('party', 'name abbreviation color')
    .select('-chunks -rawText -uploadedBy')
    .sort({ year: -1 });

  res.json(await checkIndexes(manifestos));
};



// GET /api/manifestos/:id
const getManifestoById = async (req, res) => {
  const manifesto = await Manifesto.findById(req.params.id)
    .populate('party', 'name abbreviation color')
    .select('-chunks -uploadedBy'); // exclude embedding chunks
  if (!manifesto) return res.status(404).json({ message: 'Manifesto not found' });
  res.json((await checkIndexes([manifesto]))[0]);
};

const getCatalogue = async (req, res) => {
  const entries = await sources.list();
  res.json(entries);
};

const importSansad = async (req, res) => {
  const { entryId } = req.body;
  if (typeof entryId !== 'string') return res.status(400).json({ message: 'Choose a Digital Sansad entry.' });
  const { entry, buffer } = await sources.fetchDocument(entryId);
  if (entry.year && String(req.body.year) !== entry.year) {
    return res.status(400).json({ message: 'Year must match the catalogue entry.' });
  }
  if (entry.abbreviation && (req.body.election !== entry.election || req.body.electionType !== entry.electionType ||
      typeof req.body.partyId !== 'string' || !await Party.exists({ _id: req.body.partyId, abbreviation: entry.abbreviation }))) {
    return res.status(400).json({ message: 'Party and election must match the reviewed catalogue entry.' });
  }
  return ingestPDF(req, res, buffer, new URL(entry.url).pathname.split('/').pop(), entry);
};

const uploadManifestoPDF = async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'PDF file required' });
  return ingestPDF(req, res, req.file.buffer, req.file.originalname);
};

async function ingestPDF(req, res, buffer, filename, entry) {
  const { partyId, election, year, electionType, ocrLanguage = 'eng' } = req.body;
  if (!isValidPdfBuffer(buffer)) return res.status(400).json({ message: 'Source is not a PDF.' });
  if (!pdfSource.languages.includes(ocrLanguage) || typeof partyId !== 'string' ||
      typeof election !== 'string' || !election.trim() || !/^\d{4}$/.test(String(year)) ||
      !await Party.exists({ _id: partyId })) {
    return res.status(400).json({ message: 'Check the party, election, year and OCR language.' });
  }
  const pdfHash = sansad.digest(buffer);
  const existing = await Manifesto.findOne({ pdfHash }).select('_id');
  if (existing) return res.status(409).json({ message: 'This PDF is already stored. Open the existing record to reindex.', _id: existing._id });
  const manifesto = await storePDF(buffer, {
    partyId, election, year, electionType, ocrLanguage, filename, entry, uploadedBy: req.user._id,
  });
  scheduleIndex(manifesto._id);
  res.status(201).json({ _id: manifesto._id, status: 'processing' });
}

async function storePDF(buffer, { partyId, election, year, electionType, ocrLanguage, filename, entry, uploadedBy }) {
  if (!isValidPdfBuffer(buffer)) throw new Error('Invalid PDF');
  const pdfHash = sansad.digest(buffer);
  const manifesto = new Manifesto({
    party: partyId, election: election.trim(), year: Number(year), electionType,
    pdfName: filename, pdfSize: buffer.length, pdfHash, ocrLanguage,
    sourceUrl: entry?.url, sourceParty: entry?.party, sourceLabel: entry?.label,
    fetchedAt: entry ? new Date() : undefined,
    status: 'processing', uploadedBy,
  });
  await manifesto.validate();
  manifesto.pdfId = await pdfSource.save(buffer);
  try {
    await manifesto.save();
  } catch (error) {
    await pdfSource.bucket().delete(manifesto.pdfId);
    throw error;
  }
  return manifesto;
}

// POST /api/manifestos/text  (admin only) - Add via raw text
const addManifestoText = async (req, res) => {
  const { partyId, election, year, electionType, text } = req.body;
  if (!partyId || !election || !year || typeof text !== 'string' || !text.trim())
    return res.status(400).json({ message: 'partyId, election, year, text required' });

  const manifesto = await Manifesto.create({
    party: partyId,
    election,
    year: parseInt(year),
    electionType,
    contentKey: require('../services/reliability').textKey(text),
    rawText: text,
    status: 'processing',
    uploadedBy: req.user._id,
  });

  scheduleIndex(manifesto._id);
  res.status(201).json({ _id: manifesto._id, message: 'Processing started', status: 'processing' });
};

// Background job: summarize + chunk + embed manifesto
function scheduleIndex(id) {
  indexQueue.enqueue(() => processManifesto(id));
}

async function processManifesto(manifestoId, enrich = true) {
  try {
    const doc = await Manifesto.findById(manifestoId).select('rawText pdfId ocrLanguage').lean();
    if (!doc) return;
    let rawText = doc.rawText;
    if (doc.pdfId) {
      const extracted = await pdfSource.extractDocument(await pdfSource.read(doc.pdfId), doc.ocrLanguage);
      rawText = extracted.rawText;
      await Manifesto.findByIdAndUpdate(manifestoId, extracted);
    }
    if (!rawText?.trim()) throw new Error('No readable content');
    const chunks = doc.pdfId ? ragService.chunkPages(rawText) : ragService.chunkText(rawText);
    const embeddedChunks = await ragService.embedChunks(chunks);
    if (!embeddedChunks.some(chunk => chunk.text?.trim())) throw new Error('No searchable passages');
    // Retrieval stays available when optional AI enrichment fails.
    let summary = '';
    let categories = [...new Set(chunks.map(chunk => chunk.category))];
    let processingNote = enrich ? '' : 'Indexed locally without AI enrichment.';
    if (enrich) try {
      summary = await aiService.summarizeManifesto(rawText);
      categories = await aiService.extractCategories(rawText);
    } catch {
      processingNote = 'Indexed locally. AI summary or category enrichment is incomplete.';
    }
    await Manifesto.findByIdAndUpdate(manifestoId, {
      summary, categories, chunks: embeddedChunks, processingNote, status: 'indexed',
    });

    console.log(JSON.stringify({ event: 'indexed' }));
  } catch (err) {
    await Manifesto.findByIdAndUpdate(manifestoId, { status: 'failed', processingNote: 'Processing failed. Check the PDF, OCR language and indexing service, then retry.' });
    throw err;
  }
}

// POST /api/manifestos/:id/reindex  (admin only)
const reindexManifesto = async (req, res) => {
  const manifesto = await Manifesto.findById(req.params.id);
  if (!manifesto) return res.status(404).json({ message: 'Manifesto not found' });
  if (!manifesto.pdfId && !manifesto.rawText?.trim()) {
    return res.status(400).json({ message: 'Manifesto has no raw text to reindex' });
  }

  if (manifesto.pdfId && req.body?.ocrLanguage) manifesto.ocrLanguage = req.body.ocrLanguage;
  manifesto.processingNote = '';
  manifesto.status = 'processing';
  await manifesto.save();

  scheduleIndex(manifesto._id);
  res.json({ _id: manifesto._id, message: 'Reindexing started', status: 'processing' });
};

// DELETE /api/manifestos/:id  (admin only)
const deleteManifesto = async (req, res) => {
  const manifesto = await Manifesto.findByIdAndDelete(req.params.id);
  if (!manifesto) return res.status(404).json({ message: 'Manifesto not found' });
  if (manifesto.pdfId) await pdfSource.bucket().delete(manifesto.pdfId);
  res.json({ message: 'Manifesto deleted' });
};

const getPDF = async (req, res) => {
  const doc = await Manifesto.findById(req.params.id).select('pdfId');
  if (!doc?.pdfId) return res.status(404).json({ message: 'Original PDF unavailable' });
  res.type('application/pdf');
  res.set('Content-Disposition', 'inline; filename="manifesto.pdf"');
  await pipeline(pdfSource.bucket().openDownloadStream(doc.pdfId), res);
};

module.exports = {
  storePDF, processManifesto,
  getCatalogue,
  importSansad,
  getPDF,
  getManifestos,
  getManifestoById,
  uploadManifestoPDF,
  addManifestoText,
  reindexManifesto,
  deleteManifesto,
};
