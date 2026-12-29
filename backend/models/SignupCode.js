const mongoose = require('mongoose');

// One challenge per address. TTL is only for cleanup, never for authorisation.
module.exports = mongoose.model('SignupCode', new mongoose.Schema({
  _id: String,
  digest: String,
  nonce: String,
  remaining: Number,
  expiresAt: Date,
  resendAt: Date,
  sent: Number,
  resetAt: { type: Date, expires: 0 },
}));
