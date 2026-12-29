const mongoose = require('mongoose');

const manifestoSchema = new mongoose.Schema({
  party: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true },
  election: { type: String, required: true }, 
  year: { type: Number, required: true },
  electionType: {
    type: String,
    enum: ['Lok Sabha', 'Rajya Sabha', 'State Assembly', 'Local Body'],
    default: 'Lok Sabha'
  },
  sourceUrl: String,
  sourceParty: String,
  sourceLabel: String,
  fetchedAt: Date,
  contentKey: { type: String, unique: true, sparse: true, select: false },
  pdfHash: { type: String, unique: true, sparse: true },
  ocrLanguage: { type: String, enum: ['eng', 'hin', 'tam', 'tel'] },
  pageCount: Number,
  ocrPages: [Number],
  skippedPages: [Number],
  processingNote: String,
  pdfId: mongoose.Schema.Types.ObjectId,
  pdfName: { type: String },
  pdfSize: { type: Number },
  rawText: { type: String }, // full extracted text
  summary: { type: String }, // AI-generated summary
  categories: [{ type: String }], 
  chunks: [{
    text: { type: String },
    embedding: [{ type: Number }],
    category: { type: String },
    page: Number,
    chunkIndex: { type: Number }
  }],
  status: {
    type: String,
    enum: ['uploaded', 'processing', 'indexed', 'failed'],
    default: 'uploaded'
  },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

manifestoSchema.index({ party: 1, year: -1 });
manifestoSchema.index({ status: 1 });

module.exports = mongoose.model('Manifesto', manifestoSchema);
