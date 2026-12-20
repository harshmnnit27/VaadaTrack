const Party = require('../models/Party');
const Promise = require('../models/Promise');

// GET /api/parties
const getParties = async (req, res) => {
  const { state } = req.query;
  const filter = state ? { state } : {};
  const parties = await Party.find(filter).sort({ name: 1 });
  res.json(parties);
};

const pickPartyFields = (body = {}) => {
  const allowed = ['name', 'abbreviation', 'founded', 'ideology', 'logo', 'color', 'description', 'website', 'state'];
  const out = {};
  for (const key of allowed) {
    if (body[key] !== undefined) out[key] = body[key];
  }
  return out;
};

// GET /api/parties/:id
const getPartyById = async (req, res) => {
  const party = await Party.findById(req.params.id);
  if (!party) return res.status(404).json({ message: 'Party not found' });

  const [statusCounts, categoryCounts] = await Promise.all([
    Promise.aggregate([
      { $match: { party: party._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Promise.aggregate([
      { $match: { party: party._id } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
  ]);

  const byStatus = Object.fromEntries(statusCounts.map(s => [s._id, s.count]));
  const total = statusCounts.reduce((acc, s) => acc + s.count, 0);
  const stats = {
    total,
    fulfilled: byStatus['Fulfilled'] || 0,
    partial: byStatus['Partially Fulfilled'] || 0,
    broken: byStatus['Broken'] || 0,
    pending: byStatus['Pending'] || 0,
  };

  const categoryBreakdown = Object.fromEntries(categoryCounts.map(c => [c._id, c.count]));
  res.json({ ...party.toJSON(), stats, categoryBreakdown });
};

// POST /api/parties  (admin only)
const createParty = async (req, res) => {
  const party = await Party.create(pickPartyFields(req.body));
  res.status(201).json(party);
};

// PUT /api/parties/:id  (admin only)
const updateParty = async (req, res) => {
  const party = await Party.findByIdAndUpdate(
    req.params.id,
    pickPartyFields(req.body),
    { new: true, runValidators: true }
  );
  if (!party) return res.status(404).json({ message: 'Party not found' });
  res.json(party);
};

// DELETE /api/parties/:id  (admin only)
const deleteParty = async (req, res) => {
  await Party.findByIdAndDelete(req.params.id);
  res.json({ message: 'Party deleted' });
};

// GET /api/parties/compare?ids=id1,id2
const compareParties = async (req, res) => {
  const ids = req.query.ids?.split(',') || [];
  if (ids.length < 2) return res.status(400).json({ message: 'At least 2 party IDs required' });

  const results = await Promise.all(ids.map(async (id) => {
    const party = await Party.findById(id);
    if (!party) return null;
    const promises = await Promise.find({ party: id });
    return {
      party,
      stats: {
        total: promises.length,
        fulfilled: promises.filter(p => p.status === 'Fulfilled').length,
        partial: promises.filter(p => p.status === 'Partially Fulfilled').length,
        broken: promises.filter(p => p.status === 'Broken').length,
      }
    };
  }));

  res.json(results.filter(Boolean));
};

module.exports = { getParties, getPartyById, createParty, updateParty, deleteParty, compareParties };
