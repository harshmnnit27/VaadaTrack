const mongoose = require('mongoose');
const User = require('../models/User');
const PromiseModel = require('../models/Promise');

// Derive the inbox from the same published records as the promise page.
// Removing or withdrawing evidence also removes its notification.
function buildDashboard(account, promises) {
  const byId = new Map(promises.map(p => [String(p._id), p]));
  const summary = id => {
    const row = byId.get(String(id));
    if (!row) return null;
    const { _id, title, party, election, status } = row;
    return { _id, title, party, election, status };
  };
  const notifications = [];
  for (const follow of account.following) {
    const p = byId.get(String(follow.promise));
    if (!p) continue;
    function add(event, when, message) {
      const at = new Date(when);
      if (!(at > follow.since)) return;
      notifications.push({
        id: String(event._id), promiseId: p._id, title: p.title, message, at,
        unread: !account.readThrough || at > account.readThrough,
      });
    }
    for (const h of p.statusHistory) {
      if (h.from && h.from !== h.to) add(h, h.at, h.from + ' → ' + h.to);
    }
    for (const item of p.evidence) {
      if (item.moderationStatus === 'approved') {
        add(item, item.reviewedAt || item.createdAt, 'New evidence · ' + item.title);
      }
    }
  }
  notifications.sort((a, b) => b.at - a.at);
  return {
    bookmarks: account.bookmarks.map(summary).filter(Boolean).reverse(),
    following: account.following.map(f => summary(f.promise)).filter(Boolean).reverse(),
    notifications,
  };
}

async function dashboard(req, res) {
  const account = await User.findById(req.user._id)
    .select('bookmarks following readThrough');
  if (!account) return res.sendStatus(404);
  const ids = [...account.bookmarks, ...account.following.map(f => f.promise)];
  const promises = ids.length ? await PromiseModel.find({ _id: { $in: ids } })
    .select('title party election status statusHistory._id statusHistory.from statusHistory.to statusHistory.at evidence._id evidence.moderationStatus evidence.title evidence.reviewedAt evidence.createdAt')
    .populate('party', 'abbreviation').lean() : [];
  res.json(buildDashboard(account, promises));
}

async function updateProfile(req, res) {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 80) return res.status(400).json({ message: 'Enter a name of 1–80 characters.' });
  await User.updateOne({ _id: req.user._id }, { $set: { name } }, { runValidators: true });
  res.json({ name });
}

async function setPreference(req, res) {
  const { kind, id } = req.params;
  if (!['bookmarks', 'following'].includes(kind) || !mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ message: 'Invalid preference or promise.' });
  }
  const filter = { _id: req.user._id };
  const bookmark = kind === 'bookmarks';
  let update;
  if (req.method === 'DELETE') {
    update = { $pull: { [kind]: bookmark ? id : { promise: id } } };
  } else {
    if (!await PromiseModel.exists({ _id: id })) {
      return res.status(404).json({ message: 'Promise no longer available.' });
    }
    // Replaying PUT must preserve the original subscription date.
    if (!bookmark) filter['following.promise'] = { $ne: id };
    update = bookmark ? { $addToSet: { bookmarks: id } } :
      { $push: { following: { promise: id, since: new Date() } } };
  }
  await User.updateOne(filter, update);
  res.sendStatus(204);
}

async function markRead(req, res) {
  const through = new Date(req.body.through);
  if (!Number.isFinite(through.getTime()) || through > new Date()) {
    return res.status(400).json({ message: 'Invalid notification timestamp.' });
  }
  await User.updateOne({ _id: req.user._id }, { $max: { readThrough: through } });
  res.sendStatus(204);
}

module.exports = { dashboard, updateProfile, setPreference, markRead, buildDashboard };
