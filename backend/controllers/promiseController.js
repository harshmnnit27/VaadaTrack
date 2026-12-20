const PromiseModel = require('../models/Promise');
const Party = require('../models/Party');

// GET /api/promises
const getPromises = async (req, res) => {
  const { party, category, status, election, year, search, page = 1, limit = 20 } = req.query;

  const filter = {};
  if (party) filter.party = party;
  if (category) filter.category = category;
  if (status) filter.status = status;
  if (election) filter.election = election;
  if (year) filter.year = parseInt(year);
  if (search) filter.$or = [
    { title: { $regex: search, $options: 'i' } },
    { description: { $regex: search, $options: 'i' } }
  ];

  const total = await PromiseModel.countDocuments(filter);
  const promises = await PromiseModel.find(filter)
    .populate('party', 'name abbreviation color logo')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit));

  res.json({ promises, total, page: parseInt(page), pages: Math.ceil(total / limit) });
};

const EVIDENCE_TYPES = ['news', 'government_order', 'report', 'other'];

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
  const promise = await PromiseModel.findById(req.params.id)
    .populate('party', 'name abbreviation color logo')
    .populate('evidence.submittedBy', 'name role')
    .populate('evidence.reviewedBy', 'name')
    .populate('statusHistory.changedBy', 'name role');
  if (!promise) return res.status(404).json({ message: 'Promise not found' });

  const obj = promise.toJSON();
  const isAdmin = req.user?.role === 'admin';
  const userId = req.user?._id?.toString();

  if (!isAdmin) {
    obj.evidence = (obj.evidence || []).filter((e) => {
      const modStatus = e.moderationStatus || 'approved';
      if (modStatus === 'approved') return true;
      const submitterId = e.submittedBy?._id?.toString() || e.submittedBy?.toString();
      return Boolean(userId && submitterId === userId);
    });
  }

  obj.statusHistory = (obj.statusHistory || []).sort(
    (a, b) => new Date(b.at) - new Date(a.at)
  );

  res.json(obj);
};

// POST /api/promises  (admin/analyst)
const createPromise = async (req, res) => {
  const promise = await PromiseModel.create(req.body);
  // Update party stats
  await updatePartyStats(promise.party);
  res.status(201).json(promise);
};

// PUT /api/promises/:id  (admin/analyst)
const updatePromise = async (req, res) => {
  const existing = await PromiseModel.findById(req.params.id);
  if (!existing) return res.status(404).json({ message: 'Promise not found' });

  const previousStatus = existing.status;
  const reason = req.body.reason;
  const updates = { ...req.body };
  delete updates.reason;
  delete updates.statusHistory;

  Object.assign(existing, updates);

  if (updates.status && updates.status !== previousStatus) {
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
  res.json(existing);
};

// DELETE /api/promises/:id  (admin)
const deletePromise = async (req, res) => {
  const promise = await PromiseModel.findByIdAndDelete(req.params.id);
  if (promise) await updatePartyStats(promise.party);
  res.json({ message: 'Promise deleted' });
};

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
  const evidenceItem = {
    title: title.trim(),
    url: url?.trim() || undefined,
    description: description?.trim() || '',
    date: date ? new Date(date) : undefined,
    source: source?.trim() || '',
    type: type || 'news',
    moderationStatus: isAdmin ? 'approved' : 'pending',
    submittedBy: req.user._id,
    reviewedBy: isAdmin ? req.user._id : undefined,
    reviewedAt: isAdmin ? new Date() : undefined,
    createdAt: new Date(),
  };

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

  const promise = await PromiseModel.findById(req.params.id);
  if (!promise) return res.status(404).json({ message: 'Promise not found' });

  const userId = req.user._id.toString();
  if (promise.voters.map(v => v.toString()).includes(userId))
    return res.status(400).json({ message: 'Already voted' });

  const previousStatus = promise.status;
  if (type === 'up') promise.upvotes++;
  else promise.downvotes++;
  promise.voters.push(req.user._id);

  // Auto-calculate status based on community votes
  const totalVotes = promise.upvotes + promise.downvotes;
  if (totalVotes > 0) {
    const fulfilledRatio = promise.upvotes / totalVotes;
    let newStatus = 'Pending';
    
    if (fulfilledRatio > 0.66) {
      newStatus = 'Fulfilled';
    } else if (fulfilledRatio > 0.50) {
      newStatus = 'Partially Fulfilled';
    }

    // Time-based penalty: if still pending after 5 years, it is broken
    if (newStatus === 'Pending') {
      const currentYear = new Date().getFullYear();
      if (currentYear - promise.year >= 5) {
        newStatus = 'Broken';
      }
    }

    promise.status = newStatus;
    if (newStatus !== previousStatus) {
      promise.statusHistory.push({
        from: previousStatus,
        to: newStatus,
        source: 'community',
        reason: `Updated from community votes (${promise.upvotes} up / ${promise.downvotes} down)`,
        changedBy: req.user._id,
        at: new Date(),
      });
    }
  }

  await promise.save();
  await updatePartyStats(promise.party);

  res.json({
    upvotes: promise.upvotes,
    downvotes: promise.downvotes,
    status: promise.status,
    statusHistory: promise.statusHistory,
  });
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

// Helper: recalculate party promise stats
async function updatePartyStats(partyId) {
  const promises = await PromiseModel.find({ party: partyId });
  await Party.findByIdAndUpdate(partyId, {
    totalPromises: promises.length,
    fulfilledPromises: promises.filter(p => p.status === 'Fulfilled').length,
    partialPromises: promises.filter(p => p.status === 'Partially Fulfilled').length,
    pendingPromises: promises.filter(p => p.status === 'Pending').length,
  });
}

module.exports = {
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
