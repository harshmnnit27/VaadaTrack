const { deadline, validDate } = require('../services/deadline');
const discovery = require('../services/discovery');
const { literal } = require('../middleware/security');
const PromiseModel = require('../models/Promise');
const Party = require('../models/Party');

const pickPromiseFields = (body = {}) => {
  const allowed = ['party', 'manifesto', 'election', 'year', 'title', 'description', 'category', 'status', 'tags'];
  const out = {};
  for (const key of allowed) {
    if (body[key] !== undefined) out[key] = body[key];
  }
  if (body.dueDate !== undefined) {
    if (body.dueDate && !validDate(body.dueDate)) throw Object.assign(new Error('Enter a valid deadline.'), {status:400});
    out.dueDate = body.dueDate || undefined;
  }
  return out;
};

const SORT_MAP = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  most_voted: { upvotes: -1, createdAt: -1 },
  highest_score: { verificationScore: -1, createdAt: -1 },
};

// GET /api/promises
const getPromises = async (req, res) => {
  const { party, category, status, election, year, search, sort = 'newest' } = req.query;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const filter = {};
  const reviewing = req.user?.role === 'admin' && req.query.review === 'pending';
  if (reviewing) {
    res.set('Cache-Control', 'private, no-store');
    filter.recommendation = { $exists: true };
  }
  if (party) filter.party = party;
  if (category) filter.category = category;
  if (status) filter.status = status;
  if (election) filter.election = election;
  if (year) {
    const parsedYear = parseInt(year, 10);
    if (!Number.isNaN(parsedYear)) filter.year = parsedYear;
  }
  if (search) filter.$or = [
    { title: { $regex: literal(search), $options: 'i' } },
    { description: { $regex: literal(search), $options: 'i' } }
  ];

  const sortBy = Object.hasOwn(SORT_MAP, sort) ? SORT_MAP[sort] : SORT_MAP.newest;

  const [total, promises] = await Promise.all([
    PromiseModel.countDocuments(filter),
    PromiseModel.find(filter)
      .select('party manifesto election year title description category status dueDate verifiedAt verificationScore tags upvotes downvotes createdAt updatedAt')
      .populate('party', 'name abbreviation color logo')
      .sort({ ...sortBy, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
  ]);

  res.json({ promises: promises.map(p => ({ ...p.toObject(), deadline: deadline(p) })), total, page, pages: Math.ceil(total / limit) });
};

const EVIDENCE_TYPES = ['news', 'government_order', 'report', 'other', 'scheme', 'budget', 'announcement', 'parliament'];

const discoverEvidence = async (req, res) => {
  const ids = req.body.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 50 ||
      ids.some(id => typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id))) {
    return res.status(400).json({ message: 'Choose up to 50 promises.' });
  }
  const promises = await PromiseModel.find({ _id: { $in: ids } }).select('title description year evidence.url').lean();
  const { rows, unavailable, checkedAt } = await discovery.library();
  res.set('Cache-Control','no-store');
  res.json({ unavailable, checkedAt, matches: Object.fromEntries(promises.map(p => [p._id, discovery.match(p, rows)])) });
};

const isValidHttpUrl = (value) => {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

// GET /api/promises/:id
const getPromiseById = async (req, res) => {
  const isAdmin = req.user?.role === 'admin';
  const query = PromiseModel.findById(req.params.id)
    .select(isAdmin ? '-voters' : '-voters -recommendation')
    .populate('party', 'name abbreviation color logo');
  if (isAdmin) {
    query.populate('evidence.submittedBy', 'name role')
      .populate('evidence.reviewedBy', 'name')
      .populate('statusHistory.changedBy', 'name role');
  }
  const promise = await query;
  if (!promise) return res.status(404).json({ message: 'Promise not found' });

  res.set('Cache-Control', 'private, no-store');
  const obj = promise.toJSON();
  obj.deadline = deadline(obj);
  delete obj.voters;
  const userId = req.user?._id?.toString();

  if (!isAdmin) {
    delete obj.recommendation;
    obj.evidence = (obj.evidence || []).filter((e) => {
      const modStatus = e.moderationStatus || 'approved';
      if (modStatus === 'approved') return true;
      const submitterId = e.submittedBy?._id?.toString() || e.submittedBy?.toString();
      return Boolean(userId && submitterId === userId);
    }).map(({ submittedBy, reviewedBy, ...item }) => item);
    obj.statusHistory = obj.statusHistory.map(({ changedBy, ...entry }) => entry);
  }

  obj.statusHistory = (obj.statusHistory || []).sort(
    (a, b) => new Date(b.at) - new Date(a.at)
  );

  res.json(obj);
};

// POST /api/promises  (admin only)
const createPromise = async (req, res) => {
  const fields = pickPromiseFields(req.body);
  if (req.body.sourcePage !== undefined) {
    const doc = await require('../models/Manifesto').findById(fields.manifesto).select('party year election pdfId rawText');
    if (!require('../services/excerpts').matchesPage(doc, fields, req.body.sourcePage)) {
      return res.status(400).json({ message: 'The excerpt does not match the selected manifesto page.' });
    }
    fields.sourcePage = req.body.sourcePage;
    fields.status = 'Pending';
  }
  const promise = await PromiseModel.create({
    ...fields,
    statusHistory: [{
      from: null,
      to: fields.status || 'Pending',
      source: 'admin',
      reason: 'Promise created',
      changedBy: req.user._id,
      at: new Date(),
    }],
  });
  await updatePartyStats(promise.party);
  res.status(201).json(promise);
};

// PUT /api/promises/:id  (admin only)
const updatePromise = async (req, res) => {
  const existing = await PromiseModel.findById(req.params.id);
  if (!existing) return res.status(404).json({ message: 'Promise not found' });

  const previousStatus = existing.status;
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
  const updates = pickPromiseFields(req.body);

  const previousParty = existing.party;
  Object.assign(existing, updates);
  if (['manifesto','party','election','year','description'].some(key => existing.isModified(key))) existing.sourcePage = undefined;
  if (existing.isModified()) invalidateAnalysis(existing);

  if (updates.status && updates.status !== previousStatus) {
    existing.verifiedAt = new Date();
    existing.statusHistory.push({
      from: previousStatus,
      to: updates.status,
      source: 'admin',
      reason: reason || 'Status updated by admin',
      changedBy: req.user._id,
      at: new Date(),
    });
  }

  await existing.save();
  await updatePartyStats(existing.party);
  if (!existing.party.equals(previousParty)) await updatePartyStats(previousParty);
  res.json(existing);
};

// DELETE /api/promises/:id  (admin)
const deletePromise = async (req, res) => {
  const promise = await PromiseModel.findByIdAndDelete(req.params.id);
  if (promise) await updatePartyStats(promise.party);
  res.json({ message: 'Promise deleted' });
};

// A recommendation and its published explanation depend on the exact evidence set.
function invalidateAnalysis(promise) {
  promise.verifiedAt = undefined;
  promise.recommendation = undefined;
  promise.aiAnalysis = undefined;
  promise.checks = [];
  promise.gaps = undefined;
  promise.verificationScore = 0;
}

// POST /api/promises/:id/evidence  (authenticated users; admins auto-approve)
const addEvidence = async (req, res) => {
  const { title, url, description, date, source, type } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ message: 'Evidence title is required' });
  }
  if (!isValidHttpUrl(url)) {
    return res.status(400).json({ message: 'URL must start with http:// or https://' });
  }
  if (type && !EVIDENCE_TYPES.includes(type)) {
    return res.status(400).json({ message: 'Invalid evidence type' });
  }

  const promise = await PromiseModel.findById(req.params.id);
  if (!promise) return res.status(404).json({ message: 'Promise not found' });

  const isAdmin = req.user.role === 'admin';
  if (isAdmin && (typeof description !== 'string' || !description.trim())) {
    return res.status(400).json({ message: 'Summarize the evidence before approving it.' });
  }
  if (url?.trim() && promise.evidence.some(item => item.url === url.trim())) {
    return res.status(409).json({ message: 'This source is already attached to the promise.' });
  }
  const evidenceItem = {
    title: title.trim(),
    url: url?.trim() || undefined,
    description: description?.trim() || '',
    date: date ? new Date(date) : undefined,
    source: source?.trim() || '',
    type: type || 'news',
    moderationStatus: isAdmin ? 'approved' : 'pending',
    contribution: isAdmin ? 'Admin' : 'Community',
    submittedBy: req.user._id,
    reviewedBy: isAdmin ? req.user._id : undefined,
    reviewedAt: isAdmin ? new Date() : undefined,
    createdAt: new Date(),
  };

  if (isAdmin) invalidateAnalysis(promise);
  promise.evidence.push(evidenceItem);
  await promise.save();

  const added = promise.evidence[promise.evidence.length - 1];
  res.status(201).json({
    message: isAdmin ? 'Evidence added and approved' : 'Evidence submitted for review',
    evidence: added,
  });
};

// GET /api/promises/evidence/pending  (admin only)
const getPendingEvidence = async (req, res) => {
  const promises = await PromiseModel.find({ 'evidence.moderationStatus': 'pending' })
    .populate('party', 'name abbreviation color')
    .populate('evidence.submittedBy', 'name email role')
    .select('title party election year status evidence');

  const items = [];
  promises.forEach((p) => {
    (p.evidence || []).forEach((e) => {
      if (e.moderationStatus === 'pending') {
        items.push({
          promiseId: p._id,
          promiseTitle: p.title,
          election: p.election,
          party: p.party,
          evidence: e,
        });
      }
    });
  });

  items.sort((a, b) => new Date(b.evidence.createdAt || 0) - new Date(a.evidence.createdAt || 0));
  res.json(items);
};

// PATCH /api/promises/:id/evidence/:evidenceId  (admin only)
const reviewEvidence = async (req, res) => {
  const { moderationStatus } = req.body;
  if (!['approved', 'rejected', 'pending'].includes(moderationStatus)) {
    return res.status(400).json({ message: 'moderationStatus must be approved, rejected, or pending' });
  }

  const promise = await PromiseModel.findById(req.params.id);
  if (!promise) return res.status(404).json({ message: 'Promise not found' });

  const item = promise.evidence.id(req.params.evidenceId);
  if (!item) return res.status(404).json({ message: 'Evidence item not found' });

  if ((item.moderationStatus === 'approved') !== (moderationStatus === 'approved')) {
    invalidateAnalysis(promise);
  }
  item.moderationStatus = moderationStatus;
  item.reviewedBy = req.user._id;
  item.reviewedAt = new Date();
  await promise.save();

  res.json({ message: `Evidence ${moderationStatus}`, evidence: item });
};

// DELETE /api/promises/:id/evidence/:evidenceId  (admin only)
const deleteEvidence = async (req, res) => {
  const promise = await PromiseModel.findById(req.params.id);
  if (!promise) return res.status(404).json({ message: 'Promise not found' });

  const item = promise.evidence.id(req.params.evidenceId);
  if (!item) return res.status(404).json({ message: 'Evidence item not found' });

  if (item.moderationStatus === 'approved') invalidateAnalysis(promise);
  item.deleteOne();
  await promise.save();

  res.json({ message: 'Evidence deleted' });
};

// POST /api/promises/:id/vote
const votePromise = async (req, res) => {
  const { type } = req.body; // 'up' or 'down'
  if (type !== 'up' && type !== 'down') {
    return res.status(400).json({ message: "Vote type must be 'up' or 'down'" });
  }

  // Atomic guard prevents race-condition double voting
  const incField = type === 'up' ? { upvotes: 1 } : { downvotes: 1 };
  const promise = await PromiseModel.findOneAndUpdate(
    { _id: req.params.id, voters: { $ne: req.user._id } },
    { $inc: incField, $addToSet: { voters: req.user._id } },
    { new: true, projection: { upvotes: 1, downvotes: 1 } }
  );

  if (!promise) {
    const exists = await PromiseModel.exists({ _id: req.params.id });
    if (!exists) return res.status(404).json({ message: 'Promise not found' });
    return res.status(400).json({ message: 'Already voted' });
  }

  res.json({ upvotes: promise.upvotes, downvotes: promise.downvotes });
};

// GET /api/promises/stats/overview
const getOverviewStats = async (req, res) => {
  const total = await PromiseModel.countDocuments();
  const byStatus = await PromiseModel.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } }
  ]);
  const byCategory = await PromiseModel.aggregate([
    { $group: { _id: '$category', count: { $sum: 1 } } }
  ]);
  const byParty = await PromiseModel.aggregate([
    { $group: { _id: '$party', count: { $sum: 1 }, fulfilled: { $sum: { $cond: [{ $eq: ['$status', 'Fulfilled'] }, 1, 0] } } } },
    { $lookup: { from: 'parties', localField: '_id', foreignField: '_id', as: 'party' } },
    { $unwind: '$party' }
  ]);

  res.json({ total, byStatus, byCategory, byParty });
};

// Helper: recalculate party promise stats via aggregation
async function updatePartyStats(partyId) {
  const counts = await PromiseModel.aggregate([
    { $match: { party: partyId } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const map = Object.fromEntries(counts.map(c => [c._id, c.count]));
  const totalPromises = counts.reduce((sum, c) => sum + c.count, 0);

  await Party.findByIdAndUpdate(partyId, {
    totalPromises,
    fulfilledPromises: map['Fulfilled'] || 0,
    partialPromises: map['Partially Fulfilled'] || 0,
    brokenPromises: map['Broken'] || 0,
    pendingPromises: map['Pending'] || 0,
  });
}

module.exports = {
  discoverEvidence,
  getPromises,
  getPromiseById,
  createPromise,
  updatePromise,
  deletePromise,
  votePromise,
  getOverviewStats,
  addEvidence,
  getPendingEvidence,
  reviewEvidence,
  deleteEvidence,
  updatePartyStats,
};
