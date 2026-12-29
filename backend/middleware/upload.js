const multer = require('multer');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(Object.assign(new Error('Only PDF files allowed'), { status: 400 }), false);
    }
  }
});

// Verify actual PDF magic bytes ("%PDF-") instead of trusting Content-Type alone
const isValidPdfBuffer = (buffer) => {
  if (!buffer || buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
};

module.exports = upload;
module.exports.isValidPdfBuffer = isValidPdfBuffer;
