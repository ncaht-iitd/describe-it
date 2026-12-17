// Accounts: sign up, log in, log out, and "who am I".
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const User = require('../models/User');
const auth = require('../lib/auth');
const { hashPassword, verifyPassword } = require('../lib/passwords');

const router = express.Router();

// Slow down password guessing: limited attempts per visitor
const accountLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_PER_15_MINUTES || 20),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, error: 'Too many attempts. Wait 15 minutes and try again.' },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 200;

const fail = (res, status, error) => res.status(status).json({ success: false, error });

// Used when the email is unknown, so a wrong email takes as long as a wrong password
let dummyHash;
const getDummyHash = async () => {
  dummyHash = dummyHash || await hashPassword('not-a-real-password');
  return dummyHash;
};

router.post('/auth/signup', accountLimit, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!name) return fail(res, 400, 'Enter your name.');
    if (name.length > 100) return fail(res, 400, 'Your name must be 100 characters or fewer.');
    if (!EMAIL_RE.test(email) || email.length > 254) return fail(res, 400, 'Enter a valid email address.');
    if (password.length < MIN_PASSWORD) return fail(res, 400, `Your password must be at least ${MIN_PASSWORD} characters.`);
    if (password.length > MAX_PASSWORD) return fail(res, 400, `Your password must be ${MAX_PASSWORD} characters or fewer.`);

    if (await User.exists({ email })) {
      return fail(res, 409, 'An account with this email already exists. Log in instead.');
    }

    const user = await User.create({ name, email, password_hash: await hashPassword(password), last_login_at: new Date() });
    const token = await auth.createSession(user);
    return res.status(201).json({ success: true, token, user: auth.publicUser(user) });
  } catch (err) {
    if (err?.code === 11000) return fail(res, 409, 'An account with this email already exists. Log in instead.');
    console.error('Signup error:', err.message);
    return fail(res, 500, 'Your account could not be created. Try again.');
  }
});

router.post('/auth/login', accountLimit, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) return fail(res, 400, 'Enter your email and password.');

    const user = await User.findOne({ email }).select('+password_hash');
    const ok = user
      ? await verifyPassword(password, user.password_hash)
      : (await verifyPassword(password, await getDummyHash()), false);
    if (!ok) return fail(res, 401, 'Email or password is incorrect.');

    user.last_login_at = new Date();
    await user.save();
    const token = await auth.createSession(user);
    return res.json({ success: true, token, user: auth.publicUser(user) });
  } catch (err) {
    console.error('Login error:', err.message);
    return fail(res, 500, 'You could not be logged in. Try again.');
  }
});

router.post('/auth/logout', async (req, res) => {
  try {
    await auth.endSession(req);
  } catch (err) {
    console.error('Logout error:', err.message);
  }
  res.json({ success: true });
});

// Who is signed in (if anyone) and whether they are an admin
router.get('/me', async (req, res) => {
  const user = await auth.verifyUser(req);
  res.json({ success: true, user: user || null });
});

module.exports = router;
