const aiService = require("../services/aiService");
const ragService = require("../services/ragService");
const Manifesto = require("../models/Manifesto");
const PromiseModel = require("../models/Promise");
const { updatePartyStats } = require("./promiseController");

const answers = require('../services/answers');

const chat = async (req, res) => {
  const { messages } = await answers.prepare({ messages: req.body.messages });
  const result = await aiService.complete(messages);
  res.json({ response: result.choices[0].message.content });
};

const streamChat = async (req, res) => {
  const controller = new AbortController();
  res.on('close', () => controller.abort());
  const { messages, sources } = await answers.prepare(req.body);
  if (res.destroyed) return;
  const stream = await aiService.complete(messages, true, controller.signal);
  res.set({ 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  const send = data => res.write(JSON.stringify(data) + '\n');
  send({ sources });
  try {
    for await (const part of stream) {
      const text = part.choices[0]?.delta?.content;
      if (text) send({ text });
    }
    send({ done: true });
  } catch {
    if (!res.destroyed) send({ error: 'The answer was interrupted. Please retry.' });
  } finally {
    res.end();
  }
};

const askManifesto = async (req, res) => {
  const { text, sources } = await answers.answer([req.body.manifestoId], req.body.query);
  res.json({ answer: text, sources });
};

// POST /api/ai/extract-promises
const extractPromises = async (req, res) => {
  const { manifestoId, category } = req.body;

  if (!manifestoId) {
    return res.status(400).json({
      message: "manifestoId required",
    });
  }

  const manifesto = await Manifesto.findById(manifestoId).populate(
    "party",
    "name abbreviation"
  );

  if (!manifesto) {
    return res.status(404).json({
      message: "Manifesto not found",
    });
  }

  if (req.body.method === 'excerpts') {
    if (!manifesto.pdfId || manifesto.status !== 'indexed' || !manifesto.rawText || !manifesto.party) {
      return res.status(400).json({ message: 'Choose an indexed PDF.' });
    }
    const existing = await PromiseModel.find({ party: manifesto.party._id, election: manifesto.election })
      .select('description').lean();
    const previews = require('../services/excerpts').candidates(manifesto, category, existing);
    res.set('Cache-Control', 'no-store');
    return res.json({ extracted: previews.length, promises: previews });
  }

  const promises = await aiService.extractPromises(
    manifesto.rawText,
    category
  );

  const existingPromises = await PromiseModel.find({ party: manifesto.party._id, election: manifesto.election, year: manifesto.year });
  const existingChunks = existingPromises.map(p => ({
    text: `${p.title} ${p.description}`,
    promiseId: p._id,
    originalTitle: p.title
  }));
  
  const embeddedExisting = await ragService.embedChunks(existingChunks);

  const VALID_CATEGORIES = ['Agriculture', 'Economy', 'Defence', 'Education', 'Health',
    'Infrastructure', 'Employment', 'Environment', 'Social Welfare',
    'Taxation', 'Foreign Policy', 'Governance', 'Technology', 'Other'];

  const previewPromises = await Promise.all(promises.map(async (p) => {
    let isDuplicate = false;
    let duplicateOf = null;

    if (embeddedExisting.length > 0) {
      const matches = await ragService.retrieveRelevantChunks(`${p.title} ${p.description}`, embeddedExisting, 1);
      const match = matches[0];
      if (match && match.score > 0.6) {
        isDuplicate = true;
        duplicateOf = match.originalTitle;
      }
    }

    // Ensure category matches schema enum exactly
    let validCategory = "Other";
    if (p.category) {
      const matched = VALID_CATEGORIES.find(c => c.toLowerCase() === p.category.toLowerCase());
      if (matched) validCategory = matched;
    }

    return {
      party: manifesto.party._id,
      partyName: manifesto.party.name,
      partyAbbreviation: manifesto.party.abbreviation,
      manifesto: manifesto._id,
      election: manifesto.election,
      year: manifesto.year,
      title: p.title,
      description: p.description,
      category: validCategory,
      status: "Pending", // Fulfillment status
      isDuplicate,
      duplicateOf
    };
  }));

  res.json({
    extracted: promises.length,
    promises: previewPromises,
  });
};

// POST /api/ai/analyze-promise
const analyzePromise = async (req, res) => {
  const { promiseId } = req.body;

  if (!promiseId) {
    return res.status(400).json({
      message: "promiseId required",
    });
  }

  const promise = await PromiseModel.findById(promiseId);

  if (!promise) {
    return res.status(404).json({
      message: "Promise not found",
    });
  }

  // Keep an existing draft until a reviewer explicitly resolves it.
  if (promise.recommendation) return res.json(promise.recommendation);

  // Only analyze approved (or legacy unmoderated) evidence
  const approvedEvidence = (promise.evidence || []).filter(
    (e) => !e.moderationStatus || e.moderationStatus === "approved"
  );

  if (!approvedEvidence.length) {
    return res.status(422).json({ message: "Approve at least one evidence item before analysis." });
  }

  const evidenceTexts = approvedEvidence.map((e, index) => ({
    source: index + 1, title: e.title, publisher: e.source, type: e.type, date: e.date, description: e.description,
  }));
  if (JSON.stringify(evidenceTexts).length > 48000) {
    return res.status(422).json({ message: 'Evidence exceeds the analysis limit. Review manually.' });
  }

  const analysis = await aiService.analyzePromiseFulfillment(
    promise,
    evidenceTexts
  );

  if (!PromiseModel.schema.path("status").enumValues.includes(analysis?.status) ||
      !Number.isFinite(analysis.score) || analysis.score < 0 || analysis.score > 100 ||
      typeof analysis.analysis !== "string" || !analysis.analysis.trim()) {
    return res.status(502).json({ message: "Invalid AI recommendation. Try again." });
  }

  if (!Array.isArray(analysis.checks) || analysis.checks.length !== approvedEvidence.length ||
      analysis.checks.some((c, i) => c?.source !== i + 1 ||
        !['supports', 'contradicts', 'inconclusive'].includes(c.verdict) ||
        typeof c.reason !== 'string' || !c.reason.trim()) || typeof analysis.gaps !== 'string') {
    return res.status(502).json({ message: 'Incomplete evidence review. Try again.' });
  }
  const verdicts = new Set(analysis.checks.map(c => c.verdict));
  if (analysis.status !== 'Pending' && (
    (verdicts.has('supports') && verdicts.has('contradicts')) ||
    !verdicts.has(analysis.status === 'Broken' ? 'contradicts' : 'supports'))) {
    analysis.status = 'Pending';
    analysis.analysis = 'The source checks do not establish a consistent outcome. Review the individual findings below.';
    analysis.gaps = 'The evidence is conflicting or insufficient for a definitive decision. ' + analysis.gaps;
  }
  promise.recommendation = {
    checks: analysis.checks.map((c, i) => ({
      evidenceId: approvedEvidence[i]._id, verdict: c.verdict, reason: c.reason,
    })),
    gaps: analysis.gaps,
    status: analysis.status,
    score: analysis.score,
    analysis: analysis.analysis.trim(),
  };
  await promise.save();
  res.json(promise.recommendation);
};

const reviewRecommendation = async (req, res) => {
  const { promiseId, recommendationId, decision } = req.body;
  if (!promiseId || !recommendationId || !["approve", "reject"].includes(decision)) {
    return res.status(400).json({ message: "Select a recommendation and approve or reject it." });
  }
  const promise = await PromiseModel.findById(promiseId);
  if (!promise) return res.status(404).json({ message: "Promise not found" });
  const draft = promise.recommendation;
  if (!draft || draft.id !== recommendationId) {
    return res.status(409).json({ message: "Recommendation expired. Reload the promise." });
  }

  const previousStatus = promise.status;
  if (decision === "approve") {
    promise.verifiedAt = new Date();
    promise.status = draft.status;
    promise.aiAnalysis = draft.analysis;
    promise.checks = draft.checks.map(c => c.toObject());
    promise.gaps = draft.gaps;
    promise.verificationScore = draft.score;
    promise.statusHistory.push({
      from: previousStatus,
      to: draft.status,
      source: "admin",
      reason: "Approved AI recommendation after reviewing evidence",
      assessment: draft.analysis,
      evidenceIds: draft.checks.map(check => check.evidenceId),
      changedBy: req.user._id,
    });
  }
  promise.recommendation = undefined;
  await promise.save();
  if (promise.status !== previousStatus) await updatePartyStats(promise.party);
  res.json({ status: promise.status });
};

const compareManifestos = async (req, res) => {
  const { manifestoId1, manifestoId2, topic } = req.body;
  const { text, sources } = await answers.answer([manifestoId1, manifestoId2], topic);
  res.json({ comparison: text, sources });
};

module.exports = { chat, streamChat, askManifesto, extractPromises, analyzePromise, reviewRecommendation, compareManifestos };
