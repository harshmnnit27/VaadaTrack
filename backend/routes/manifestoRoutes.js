const express = require('express');
const asyncHandler = require('express-async-handler');
const router = express.Router();
const {
  getCatalogue, importSansad,
  getPDF,
  getManifestos,
  getManifestoById,
  uploadManifestoPDF,
  addManifestoText,
  reindexManifesto,
  deleteManifesto,
} = require('../controllers/manifestoController');
const { protect, adminOnly } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.get('/', asyncHandler(getManifestos));
router.get('/sansad', protect, adminOnly, asyncHandler(getCatalogue));
router.post('/sansad', protect, adminOnly, asyncHandler(importSansad));
router.get('/:id/pdf', asyncHandler(getPDF));
router.get('/:id', asyncHandler(getManifestoById));
router.post('/upload', protect, adminOnly, upload.single('pdf'), asyncHandler(uploadManifestoPDF));
router.post('/text', protect, adminOnly, asyncHandler(addManifestoText));
router.post('/:id/reindex', protect, adminOnly, asyncHandler(reindexManifesto));
router.delete('/:id', protect, adminOnly, asyncHandler(deleteManifesto));

module.exports = router;
