const mongoose = require('mongoose');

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
    enum: ['Fulfilled', 'Partially Fulfilled', 'Broken', 'Pending'],
    default: 'Pending'
  },

  verificationScore: { type: Number, min: 0, max: 100, default: 0 },
  

  evidence: [{
    title: { type: String, required: true },
    url: { type: String },
    description: { type: String },
    date: { type: Date },
    source: { type: String },
    type: { type: String, enum: ['news', 'government_order', 'report', 'other'], default: 'news' },
    moderationStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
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
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now }
  }],

  aiAnalysis: { type: String }, 
  tags: [{ type: String }],

  upvotes: { type: Number, default: 0 },
  downvotes: { type: Number, default: 0 },
 
  voters: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],

}, { timestamps: true });

promiseSchema.index({ party: 1, category: 1, status: 1 });
promiseSchema.index({ year: -1, createdAt: -1 });
promiseSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('Promise', promiseSchema);
