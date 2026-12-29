const express = require('express');
const asyncHandler = require('express-async-handler');
const router = express.Router();
const { forgotPassword, resetPassword, requestCode, register, login, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

router.post('/register/request-code', asyncHandler(requestCode));
router.post('/register', asyncHandler(register));
router.post('/forgot-password', asyncHandler(forgotPassword));
router.post('/reset-password', asyncHandler(resetPassword));
router.post('/login', asyncHandler(login));
router.get('/me', protect, asyncHandler(getMe));

module.exports = router;
