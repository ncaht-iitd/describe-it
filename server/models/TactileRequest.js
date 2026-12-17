const mongoose = require('mongoose');

const STATUSES = ['Requested', 'In Progress', 'Completed', 'Rejected'];

// A request for a tactile version of an image a user uploaded.
// The image itself is kept here (resized, well under MongoDB's 16 MB limit) and is left out of
// queries unless asked for, so listing requests stays light.
const tactileRequestSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  description: { type: String, required: true, maxlength: 20000 },
  additional_info: { type: String, default: '', maxlength: 5000 },
  status: { type: String, enum: STATUSES, default: 'Requested' },
  image: {
    data: { type: Buffer, select: false },
    content_type: String,
  },
  request_date: { type: Date, default: Date.now },
  estimated_completion_date: Date,
});

const TactileRequest = mongoose.models.TactileRequest
  || mongoose.model('TactileRequest', tactileRequestSchema, 'tactile_requests');

module.exports = TactileRequest;
module.exports.STATUSES = STATUSES;
