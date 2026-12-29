const { randomInt, randomBytes, createHmac, timingSafeEqual } = require('node:crypto');
const SignupCode = require('../models/SignupCode');

const digest = (key, nonce, code) => createHmac('sha256', process.env.JWT_SECRET)
  .update(JSON.stringify(['signup', key, nonce, code])).digest('hex');

async function issue(email, send, purpose = 'signup') {
  const key = purpose === 'signup' ? email : purpose + ':' + email;
  const code = String(randomInt(1000000)).padStart(6, '0');
  const nonce = randomBytes(16).toString('hex');
  const now = new Date();
  const resetAt = new Date(+now + 3600000);
  // A concurrent request or an ineligible address collides on the email _id.
  try {
    await SignupCode.updateOne({
      _id: key, resendAt: { $lte: now },
      $or: [{ sent: { $lt: 5 } }, { resetAt: { $lte: now } }],
    }, [{ $set: {
      nonce, digest: digest(key, nonce, code), remaining: 5,
      expiresAt: new Date(+now + 600000), resendAt: new Date(+now + 60000),
      sent: { $cond: [{ $gt: ['$resetAt', now] }, { $add: ['$sent', 1] }, 1] },
      resetAt: { $cond: [{ $gt: ['$resetAt', now] }, '$resetAt', resetAt] },
    } }], { upsert: true });
  } catch (err) {
    if (err.code === 11000) return false;
    throw err;
  }
  try {
    await send(email, code);
  } catch {
    await SignupCode.updateOne({ _id: key, nonce }, { $set: { remaining: 0 } });
    throw new Error('Email delivery failed');
  }
  return true;
}

async function consume(email, code, purpose = 'signup') {
  const key = purpose === 'signup' ? email : purpose + ':' + email;
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  // Reserve an attempt atomically, even for concurrent submissions.
  const challenge = await SignupCode.findOneAndUpdate({
    _id: key, remaining: { $gt: 0 }, expiresAt: { $gt: new Date() },
  }, { $inc: { remaining: -1 } });
  if (!challenge || !timingSafeEqual(Buffer.from(challenge.digest),
    Buffer.from(digest(key, challenge.nonce, code)))) return false;
  const used = await SignupCode.updateOne({
    _id: key, nonce: challenge.nonce, expiresAt: { $gt: new Date() },
  }, { $set: { remaining: 0 }, $unset: { nonce: 1, digest: 1 } });
  return used.modifiedCount === 1;
}

module.exports = { issue, consume };
