const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const User = require('../models/User');
const PromiseModel = require('../models/Promise');
const { buildDashboard, dashboard, setPreference, updateProfile, markRead } = require('../controllers/accountController');

const user = { _id: new Types.ObjectId() };
const id = new Types.ObjectId();
const date = day => new Date(2024, 0, day);
const account = { bookmarks: [id], following: [{ promise: id, since: date(2) }], readThrough: date(3) };
const promise = {
  _id: id, title: 'Schools', status: 'Fulfilled', voters: ['private'],
  statusHistory: [
    { _id: 'old', from: 'Broken', to: 'Pending', at: date(1) },
    { _id: 'change', from: 'Pending', to: 'Fulfilled', at: date(3) },
    { _id: 'same', from: 'Fulfilled', to: 'Fulfilled', at: date(4) },
  ],
  evidence: [
    { _id: 'approved', moderationStatus: 'approved', createdAt: date(1), reviewedAt: date(4), title: 'Order' },
    { _id: 'pending', moderationStatus: 'pending', createdAt: date(4), title: 'private' },
    { _id: 'rejected', moderationStatus: 'rejected', reviewedAt: date(5), title: 'private' },
  ],
};
function response() {
  return {
    status(n) { this.code = n; return this; },
    sendStatus(n) { this.code = n; },
    json(body) { this.body = body; },
  };
}

test('only newer published changes and approved evidence enter the inbox', () => {
  const data = buildDashboard(account, [promise]);
  assert.deepEqual(data.notifications.map(n => [n.id, n.unread]), [['approved', true], ['change', false]]);
  assert.doesNotMatch(JSON.stringify(data), /private|voters|reviewedBy/);
  const withdrawn = { ...promise, evidence: [] };
  assert.equal(buildDashboard(account, [withdrawn]).notifications.length, 1);
  assert.equal(buildDashboard({ ...account, following: [] }, [promise]).notifications.length, 0);
  assert.deepEqual(buildDashboard(account, []), { bookmarks: [], following: [], notifications: [] });
});

test('legacy accounts get empty collections and account queries exclude password', async t => {
  t.mock.method(User.collection, 'findOne', async (filter, options) => {
    assert.deepEqual(filter._id, user._id);
    assert.deepEqual(options.projection, { bookmarks: 1, following: 1, readThrough: 1 });
    return { _id: user._id };
  });
  const res = response();
  await dashboard({ user }, res);
  assert.deepEqual(res.body, { bookmarks: [], following: [], notifications: [] });
});

test('profile updates only change the authenticated display name', async t => {
  const update = t.mock.method(User, 'updateOne', async () => {});
  const res = response();
  await updateProfile({ user, body: { name: '  Reader ', role: 'admin', email: 'other' } }, res);
  assert.deepEqual(update.mock.calls[0].arguments.slice(0,2), [{ _id: user._id }, { $set: { name: 'Reader' } }]);
  await updateProfile({ user, body: { name: '   ' } }, res);
  assert.equal(res.code, 400);
  assert.equal(update.mock.callCount(), 1);
});

test('follows preserve their start date on repeated requests and bookmarks stay independent', async t => {
  t.mock.method(PromiseModel, 'exists', async () => true);
  const update = t.mock.method(User, 'updateOne', async () => {});
  const req = { user, method: 'PUT', params: { kind: 'following', id: String(id) } };
  await setPreference(req, response());
  assert.deepEqual(update.mock.calls[0].arguments[0], { _id: user._id, 'following.promise': { $ne: String(id) } });
  await setPreference({ ...req, method: 'DELETE' }, response());
  assert.deepEqual(update.mock.calls[1].arguments[1], { $pull: { following: { promise: String(id) } } });
  req.params.kind = 'bookmarks';
  await setPreference(req, response());
  assert.deepEqual(update.mock.calls[2].arguments[1], { $addToSet: { bookmarks: String(id) } });
  req.params.kind = 'role';
  const res = response();
  await setPreference(req, res);
  assert.equal(res.code, 400);
  assert.equal(update.mock.callCount(), 3);
});

test('read receipts advance through the displayed timestamp only', async t => {
  const update = t.mock.method(User, 'updateOne', async () => {});
  const res = response();
  await markRead({ user, body: { through: date(3).toISOString() } }, res);
  assert.deepEqual(update.mock.calls[0].arguments, [{ _id: user._id }, { $max: { readThrough: date(3) } }]);
  await markRead({ user, body: { through: '2099-01-01' } }, res);
  assert.equal(res.code, 400);
});
