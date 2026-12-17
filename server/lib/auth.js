// Who is calling? Signed-in browsers send their session token (Authorization: Bearer ...).
// We look up the session in MongoDB; nothing about the user is trusted from the browser.
// Admins are users with role "admin", or whose email is listed in ADMIN_EMAILS (comma separated).
//
// This is the only place that decides who someone is and what they may do.
const crypto = require('crypto');
const User = require('../models/User');
const Session = require('../models/Session');

const SESSION_DAYS = 30;

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

function adminEmails() {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** The parts of a user that are safe to send to the browser. */
function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    isAdmin: user.role === 'admin' || adminEmails().includes(user.email),
  };
}

function bearerToken(req) {
  const header = req.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

/** Start a session for this user and return the token for the browser to keep. */
async function createSession(user) {
  const token = crypto.randomBytes(32).toString('base64url');
  await Session.create({
    token_hash: hashToken(token),
    user: user._id,
    expires_at: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000),
  });
  return token;
}

/** End the session the request was made with (log out). */
async function endSession(req) {
  const token = bearerToken(req);
  if (token) await Session.deleteOne({ token_hash: hashToken(token) });
}

/** The signed-in user ({ id, name, email, isAdmin }) or null. */
async function verifyUser(req) {
  const token = bearerToken(req);
  if (!token) return null;
  try {
    const session = await Session.findOne({ token_hash: hashToken(token), expires_at: { $gt: new Date() } });
    if (!session) return null;
    const user = await User.findById(session.user);
    return user ? publicUser(user) : null;
  } catch {
    return null;
  }
}

// Middleware calls `module.exports.verifyUser` so tests can replace it.

/** Express middleware: only signed-in users pass. Sets req.user. */
function requireUser(req, res, next) {
  module.exports.verifyUser(req).then((user) => {
    if (!user) return res.status(401).json({ success: false, error: 'Log in to do this.' });
    req.user = user;
    return next();
  }).catch(next);
}

/** Express middleware: only admins pass. Sets req.user. */
function requireAdmin(req, res, next) {
  module.exports.verifyUser(req).then((user) => {
    if (!user) return res.status(401).json({ success: false, error: 'Log in with an admin account to do this.' });
    if (!user.isAdmin) return res.status(403).json({ success: false, error: 'Only admins can do this.' });
    req.user = user;
    return next();
  }).catch(next);
}

module.exports = {
  verifyUser, requireUser, requireAdmin, createSession, endSession, publicUser, SESSION_DAYS,
};
