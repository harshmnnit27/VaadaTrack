const express = require('express');
const router = express.Router();
const {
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
} = require('../controllers/promiseController');
const { protect, optionalProtect, adminOnly } = require('../middleware/auth');

router.get('/', getPromises);
router.get('/stats/overview', getOverviewStats);
router.get('/evidence/pending', protect, adminOnly, getPendingEvidence);
router.get('/:id', optionalProtect, getPromiseById);
router.post('/', protect, adminOnly, createPromise);
router.put('/:id', protect, adminOnly, updatePromise);
router.delete('/:id', protect, adminOnly, deletePromise);
router.post('/:id/vote', protect, votePromise);
router.post('/:id/evidence', protect, addEvidence);
router.patch('/:id/evidence/:evidenceId', protect, adminOnly, reviewEvidence);
router.delete('/:id/evidence/:evidenceId', protect, adminOnly, deleteEvidence);

module.exports = router;
