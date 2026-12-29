const isEmail = require('validator/lib/isEmail');
const signupCode = require('../services/signupCode');
const { mailer } = require('../services/signupMail');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const generateToken = user =>
  jwt.sign({ id: user._id, version: user.sessionVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

function address(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return isEmail(email, { allow_utf8_local_part: false, allow_display_name: false }) &&
    !/[<>,;\\"]/.test(email) ? email : '';
}

const requestCode = async (req, res) => {
  const email = address(req.body.email);
  if (!email) return res.status(400).json({ message: 'Enter a valid email address.' });
  const send = mailer();
  if (!send) return res.status(503).json({ message: 'Email verification is not configured. Please contact the site administrator.' });
  try {
    if (!await signupCode.issue(email, send)) {
      return res.status(429).json({ message: 'Wait one minute between codes. You can request up to five per hour.' });
    }
  } catch {
    return res.status(503).json({ message: 'Unable to send a code. Please try again later.' });
  }
  res.status(202).json({ message: 'Check your email for a six-digit code.' });
};

const register = async (req, res) => {
  const { name, password, code } = req.body;
  const normalizedEmail = address(req.body.email);
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName || trimmedName.length > 100 || !normalizedEmail)
    return res.status(400).json({ message: 'Enter a valid name and email address.' });
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72)
    return res.status(400).json({ message: 'Choose a password of at least 12 characters and at most 72 bytes.' });
  if (!await signupCode.consume(normalizedEmail, code))
    return res.status(400).json({ message: 'Incorrect or expired code. Request a new code after five attempts.' });
  if (await User.exists({ email: normalizedEmail }))
    return res.status(409).json({ message: 'This email is already registered. Please sign in.' });

  const user = await User.create({ name: trimmedName, email: normalizedEmail, password, emailVerifiedAt: new Date() });
  res.status(201).json({
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    token: generateToken(user),
  });
};

const resetScope = user => 'reset:' + user._id + ':' + (user.sessionVersion ?? 0);

const forgotPassword = async (req, res) => {
  const email = address(req.body.email);
  if (!email) return res.status(400).json({ message: 'Enter a valid email address.' });
  const send = mailer();
  if (!send) return res.status(503).json({ message: 'Password recovery is temporarily unavailable.' });

  // Reply before lookup and SMTP so response times do not disclose account existence.
  res.status(202).json({ message: 'If this email is registered, a reset code will arrive shortly.' });
  try {
    const user = await User.findOne({ email }).select('_id sessionVersion');
    if (user) await signupCode.issue(email, (to, code) => send(to, code, true), resetScope(user));
  } catch {
    console.error(JSON.stringify({ event: 'password_reset_delivery_failed' }));
  }
};

const resetPassword = async (req, res) => {
  const email = address(req.body.email);
  const { code, password } = req.body;
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72)
    return res.status(400).json({ message: 'Choose a password of at least 12 characters and at most 72 bytes.' });
  const user = email && await User.findOne({ email });
  if (!user || !await signupCode.consume(email, code, resetScope(user)))
    return res.status(400).json({ message: 'Incorrect or expired code. Request a new code after five attempts.' });

  user.password = password;
  user.sessionVersion = (user.sessionVersion ?? 0) + 1;
  user.emailVerifiedAt = user.emailVerifiedAt || new Date();
  await user.save(); // The User pre-save hook hashes the new password.
  res.json({ message: 'Password updated. Sign in with your new password.' });
};

// POST /api/auth/login
const login = async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!normalizedEmail || typeof password !== 'string' || !password)
    return res.status(400).json({ message: 'Email and password required' });

  const user = await User.findOne({ email: normalizedEmail });

  if (!user || !(await user.matchPassword(password)))
    return res.status(401).json({ message: 'Invalid email or password' });

  res.json({
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    token: generateToken(user),
  });
};

// GET /api/auth/me
const getMe = async (req, res) => {
  res.json(req.user);
};

module.exports = { forgotPassword, resetPassword, requestCode, register, login, getMe };
