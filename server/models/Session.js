const mongoose = require('mongoose');

// One signed-in browser. The browser keeps a random token; we keep only its SHA-256 hash,
// so a copy of the database cannot be used to sign in. MongoDB removes expired sessions.
const sessionSchema = new mongoose.Schema({
  token_hash: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  created_at: { type: Date, default: Date.now },
  expires_at: { type: Date, required: true, index: { expires: 0 } },
});

module.exports = mongoose.models.Session || mongoose.model('Session', sessionSchema, 'sessions');
