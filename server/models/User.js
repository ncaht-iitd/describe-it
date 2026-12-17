const mongoose = require('mongoose');

// A Describe-it account. Passwords are never stored, only a scrypt hash (see lib/passwords.js).
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  password_hash: { type: String, required: true, select: false },
  // Admins can save descriptions to the library and manage tactile requests.
  // Emails listed in ADMIN_EMAILS are admins too, without changing this field.
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  created_at: { type: Date, default: Date.now },
  last_login_at: Date,
});

module.exports = mongoose.models.User || mongoose.model('User', userSchema, 'users');
