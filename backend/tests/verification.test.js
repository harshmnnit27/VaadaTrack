const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
process.env.GROQ_API_KEY = 'test-only';
const Model = require('../models/Promise');
const Party = require('../models/Party');
const ai = require('../services/aiService');
const { analyzePromise, reviewRecommendation } = require('../controllers/aiController');
const { votePromise, getPromises, getPromiseById, reviewEvidence } = require('../controllers/promiseController');
const { adminOnly } = require('../middleware/auth');
const { getPartyById } = require('../controllers/partyController');

const user = { _id: new Types.ObjectId(), role: 'admin' };
const draft = { status: 'Fulfilled', score: 92, analysis: 'Reviewed report', gaps: 'None', checks: [{ source: 1, verdict: 'supports', reason: 'Completed' }] };

function response() {
  return {
    code: 200,
    set() {},
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };
}

function fixture(t) {
  const doc = new Model({
    title: 'Build schools', description: 'Build ten schools', year: 2017,
    election: 'General', party: new Types.ObjectId(), voters: [user._id],
    evidence: ['approved', 'pending', 'rejected'].map(moderationStatus => ({
      title: moderationStatus, moderationStatus, submittedBy: user._id, reviewedBy: user._id,
    })),
  });
  t.mock.method(Model, 'findById', async () => doc);
  t.mock.method(doc, 'save', async () => doc.validate());
  return { doc, req: { user, params: { id: doc.id }, body: { promiseId: doc.id } } };
}

test('votes only increment opinion counters and retain the duplicate guard', async t => {
  const res = response();
  t.mock.method(Model, 'findOneAndUpdate', async (filter, update) => {
    assert.equal(filter.voters.$ne, user._id);
    assert.deepEqual(update, { $inc: { upvotes: 1 }, $addToSet: { voters: user._id } });
    return { upvotes: 1, downvotes: 0, status: 'Pending', verificationScore: 0 };
  });
  const req = { params: { id: 'example' }, user, body: { type: 'up' } };
  await votePromise(req, res);
  assert.deepEqual(res.body, { upvotes: 1, downvotes: 0 });
  Model.findOneAndUpdate.mock.mockImplementation(async () => null);
  t.mock.method(Model, 'exists', async () => true);
  await votePromise(req, res);
  assert.equal(res.code, 400);
});

test('public list uses a projection without private fields', async t => {
  t.mock.method(Model, 'countDocuments', async () => 0);
  t.mock.method(Model, 'find', () => ({
    select(fields) {
      assert.ok(fields.includes('title'));
      assert.doesNotMatch(fields, /voters|evidence|recommendation|statusHistory/);
      return this;
    },
    populate() { return this; }, sort() { return this; }, skip() { return this; }, limit() { return []; },
  }));
  await getPromises({ query: {} }, response());
});

test('public details exclude drafts, private evidence and identity fields', async t => {
  const { doc, req } = fixture(t);
  doc.recommendation = { ...draft, checks: [] };
  doc.statusHistory.push({ to: 'Pending', source: 'admin', changedBy: user._id });
  Model.findById.mock.mockImplementation(() => ({
    select() { return this; }, populate() { return this; }, toJSON: () => doc.toJSON(),
  }));
  const res = response();
  await getPromiseById({ params: req.params }, res);
  assert.deepEqual(res.body.evidence.map(e => e.title), ['approved']);
  assert.doesNotMatch(JSON.stringify(res.body), /voters|recommendation|submittedBy|reviewedBy|changedBy/);
  await getPromiseById(req, res);
  assert.equal(res.body.evidence.length, 3);
  assert.equal(res.body.recommendation.score, 92);
});

test('analysis uses approved evidence and only approval publishes and updates party totals', async t => {
  const { doc, req } = fixture(t);
  t.mock.method(ai, 'analyzePromiseFulfillment', async (_, texts) => {
    assert.deepEqual(texts.map(e => e.title), ['approved']);
    return draft;
  });
  const res = response();
  await analyzePromise(req, res);
  assert.equal(doc.status, 'Pending');
  assert.equal(doc.aiAnalysis, undefined);
  assert.equal(doc.statusHistory.length, 0);
  req.body.recommendationId = res.body.id;
  req.body.decision = 'approve';
  req.body.status = 'Broken';
  t.mock.method(Model, 'aggregate', async () => [{ _id: 'Fulfilled', count: 1 }]);
  const update = t.mock.method(Party, 'findByIdAndUpdate', async () => {});
  await reviewRecommendation(req, res);
  assert.equal(doc.status, draft.status);
  assert.ok(doc.verifiedAt instanceof Date);
  assert.equal(doc.verificationScore, draft.score);
  assert.equal(doc.aiAnalysis, draft.analysis);
  assert.ok(doc.checks[0].evidenceId.equals(doc.evidence[0]._id));
  assert.equal(doc.recommendation, undefined);
  assert.equal(doc.statusHistory[0].source, 'admin');
  assert.equal(doc.statusHistory[0].assessment, draft.analysis);
  assert.ok(doc.statusHistory[0].evidenceIds[0].equals(doc.evidence[0]._id));
  assert.equal(update.mock.calls[0].arguments[1].fulfilledPromises, 1);
  await reviewRecommendation(req, res);
  assert.equal(res.code, 409);
});

test('rejection preserves the published result', async t => {
  const { doc, req } = fixture(t);
  doc.recommendation = { ...draft, checks: [] };
  doc.aiAnalysis = 'Earlier review';
  req.body.recommendationId = doc.recommendation.id;
  req.body.decision = 'reject';
  await reviewRecommendation(req, response());
  assert.equal(doc.recommendation, undefined);
  assert.equal(doc.aiAnalysis, 'Earlier review');
  assert.equal(doc.status, 'Pending');
});

test('evidence withdrawal expires drafts and prevents analysis without approved evidence', async t => {
  const { doc, req } = fixture(t);
  doc.recommendation = { ...draft, checks: [] };
  doc.verifiedAt = new Date();
  req.params.evidenceId = doc.evidence[0].id;
  req.body.moderationStatus = 'rejected';
  const res = response();
  await reviewEvidence(req, res);
  assert.equal(doc.verifiedAt, undefined);
  assert.equal(doc.recommendation, undefined);
  t.mock.method(ai, 'analyzePromiseFulfillment', assert.fail);
  await analyzePromise(req, res);
  assert.equal(res.code, 422);
});

test('invalid AI output cannot be reviewed', async t => {
  const { doc, req } = fixture(t);
  t.mock.method(ai, 'analyzePromiseFulfillment', async () => ({ ...draft, score: 150 }));
  const res = response();
  await analyzePromise(req, res);
  assert.equal(res.code, 502);
  assert.equal(doc.recommendation, undefined);
});

test('ordinary accounts cannot pass admin review middleware', () => {
  const res = response();
  adminOnly({ user: { role: 'user' } }, res, assert.fail);
  assert.equal(res.code, 403);
});

test('party details aggregate status and category counts', async t => {
  t.mock.method(Party, 'findById', async () => new Party());
  t.mock.method(Model, 'aggregate', async pipeline => [
    { _id: pipeline[1].$group._id === '$status' ? 'Fulfilled' : 'Education', count: 2 },
  ]);
  const res = response();
  await getPartyById({ params: {} }, res);
  assert.equal(res.body.stats.fulfilled, 2);
  assert.equal(res.body.categoryBreakdown.Education, 2);
});

test('inconclusive checks cannot justify a fulfilled recommendation', async t => {
  const { doc, req } = fixture(t);
  t.mock.method(ai, 'analyzePromiseFulfillment', async () => ({
    ...draft, checks: [{source:1,verdict:'inconclusive',reason:'Only an announcement'}],
  }));
  await analyzePromise(req,response());
  assert.equal(doc.recommendation.status,'Pending');
  assert.equal(doc.statusHistory.length,0);
});
