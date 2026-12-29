const express = require('express');
const asyncHandler = require('express-async-handler');
const router = express.Router();
const { chat, streamChat, askManifesto, extractPromises, analyzePromise, reviewRecommendation, compareManifestos } = require('../controllers/aiController');
const { protect, adminOnly } = require('../middleware/auth');

router.post('/stream', asyncHandler(streamChat));
router.post('/chat', asyncHandler(chat));
router.post('/ask-manifesto', asyncHandler(askManifesto));
router.post('/extract-promises', protect, adminOnly, asyncHandler(extractPromises));
router.post('/analyze-promise', protect, adminOnly, asyncHandler(analyzePromise));
router.post('/review-recommendation', protect, adminOnly, asyncHandler(reviewRecommendation));
router.post('/compare-manifestos', asyncHandler(compareManifestos));

module.exports = router;
