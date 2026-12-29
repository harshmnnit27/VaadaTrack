const mongoose = require('mongoose');

const statuses = ['Fulfilled', 'Partially Fulfilled', 'Broken', 'Pending'];
const checkSchema = new mongoose.Schema({
  evidenceId: { type: mongoose.Schema.Types.ObjectId, required: true },
  verdict: { type: String, enum: ['supports', 'contradicts', 'inconclusive'], required: true },
  reason: { type: String, required: true },
}, { _id: false });
const recommendationSchema = new mongoose.Schema({
  status: { type: String, enum: statuses, required: true },
  analysis: { type: String, required: true },
  score: { type: Number, min: 0, max: 100, required: true },
  checks: [checkSchema],
  gaps: String,
  generatedAt: { type: Date, default: Date.now },
});

const promiseSchema = new mongoose.Schema({
  party: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true },
  manifesto: { type: mongoose.Schema.Types.ObjectId, ref: 'Manifesto' },
  election: { type: String, required: true },
  year: { type: Number, required: true },

  title: { type: String, required: true }, 
  description: { type: String, required: true }, 
  category: {
    type: String,
    enum: ['Agriculture', 'Economy', 'Defence', 'Education', 'Health',
      'Infrastructure', 'Employment', 'Environment', 'Social Welfare',
      'Taxation', 'Foreign Policy', 'Governance', 'Technology', 'Other'],
    default: 'Other'
  },

  status: {
    type: String,
    enum: [...statuses, 'In Progress', 'Unverifiable'],
    default: 'Pending'
  },

  sourcePage: Number,
  dueDate: String,
  verifiedAt: Date,
  contentKey: { type: String, unique: true, sparse: true, select: false },
  verificationScore: { type: Number, min: 0, max: 100, default: 0 },
  

  evidence: [{
    title: { type: String, required: true },
    url: { type: String },
    description: { type: String },
    date: { type: Date },
    source: { type: String },
    type: { type: String, enum: ['news', 'government_order', 'report', 'other', 'scheme', 'budget', 'announcement', 'parliament'], default: 'news' },
    moderationStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
    contribution: { type: String, enum: ['Admin', 'Community'] },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    createdAt: { type: Date, default: Date.now }
  }],

  statusHistory: [{
    from: { type: String },
    to: { type: String, required: true },
    source: { type: String, enum: ['admin', 'ai', 'community'], required: true },
    reason: { type: String },
    evidenceIds: [mongoose.Schema.Types.ObjectId],
    assessment: String,
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now }
  }],

  checks: [checkSchema],
  gaps: String,
  recommendation: recommendationSchema,
  aiAnalysis: { type: String }, 
  tags: [{ type: String }],

  upvotes: { type: Number, default: 0 },
  downvotes: { type: Number, default: 0 },
 
  voters: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], select: false },

}, { timestamps: true, optimisticConcurrency: true });

promiseSchema.pre('validate', function () {
  if (this.isNew || ['party','year','election','title'].some(key => this.isModified(key))) {
    this.contentKey = require('../services/reliability').promiseKey(this);
  }
});

promiseSchema.index({ party: 1, category: 1, status: 1 });
promiseSchema.index({ year: -1, createdAt: -1 });
promiseSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('Promise', promiseSchema);
