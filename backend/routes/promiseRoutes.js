const express = require('express');
const asyncHandler = require('express-async-handler');
const router = express.Router();
const {
  discoverEvidence, getPromises,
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
} = require('../controllers/promiseController');
const { protect, optionalProtect, adminOnly } = require('../middleware/auth');

router.get('/', optionalProtect, asyncHandler(getPromises));
router.get('/stats/overview', asyncHandler(getOverviewStats));
router.get('/evidence/pending', protect, adminOnly, asyncHandler(getPendingEvidence));
router.get('/:id', optionalProtect, asyncHandler(getPromiseById));
router.post('/discover', protect, adminOnly, asyncHandler(discoverEvidence));
router.post('/', protect, adminOnly, asyncHandler(createPromise));
router.put('/:id', protect, adminOnly, asyncHandler(updatePromise));
router.delete('/:id', protect, adminOnly, asyncHandler(deletePromise));
router.post('/:id/vote', protect, asyncHandler(votePromise));
router.post('/:id/evidence', protect, asyncHandler(addEvidence));
router.patch('/:id/evidence/:evidenceId', protect, adminOnly, asyncHandler(reviewEvidence));
router.delete('/:id/evidence/:evidenceId', protect, adminOnly, asyncHandler(deleteEvidence));

module.exports = router;
