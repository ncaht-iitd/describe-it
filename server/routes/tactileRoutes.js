// Tactile requests: a signed-in user uploads an image with its description and asks for a
// tactile version. Users see their own requests; admins see and manage everyone's.
const express = require('express');
const multer = require('multer');
const mongoose = require('mongoose');
const sharp = require('sharp');
const TactileRequest = require('../models/TactileRequest');
const auth = require('../lib/auth');

const router = express.Router();

const MAX_UPLOAD_MB = 10;
const MAX_SIDE = 2000; // pixels; enough detail for a tactile artist, small enough to store

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
});

// Turn multer's errors into plain messages
function receiveImage(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    const error = err.code === 'LIMIT_FILE_SIZE'
      ? `The image must be smaller than ${MAX_UPLOAD_MB} MB.`
      : 'The image could not be uploaded. Try again.';
    return res.status(400).json({ success: false, error });
  });
}

const fail = (res, status, error) => res.status(status).json({ success: false, error });

/** What the browser sees for one request (never the image bytes). */
function toJson(doc) {
  const user = doc.user && doc.user.email ? doc.user : null;
  return {
    id: String(doc._id),
    description: doc.description,
    additionalInfo: doc.additional_info || '',
    status: doc.status,
    requestDate: doc.request_date,
    estimatedCompletionDate: doc.estimated_completion_date || null,
    hasImage: Boolean(doc.image?.content_type),
    ...(user ? { userId: String(user._id), userName: user.name, userEmail: user.email } : {}),
  };
}

// Load a request the caller may see: their own, or any if they are an admin
async function findVisible(req, res, select = '') {
  if (!mongoose.isValidObjectId(req.params.id)) {
    fail(res, 404, 'Request not found.');
    return null;
  }
  const doc = await TactileRequest.findById(req.params.id).select(select);
  if (!doc || (!req.user.isAdmin && String(doc.user) !== req.user.id)) {
    fail(res, 404, 'Request not found.');
    return null;
  }
  return doc;
}

// Shrink big images and keep PNG diagrams as PNG (sharp text and lines); everything else becomes JPEG
async function prepareImage(file) {
  const img = sharp(file.buffer, { failOn: 'error' }).rotate().resize({
    width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true,
  });
  const meta = await sharp(file.buffer).metadata();
  if (meta.format === 'png') {
    return { data: await img.png({ compressionLevel: 9 }).toBuffer(), content_type: 'image/png' };
  }
  return { data: await img.jpeg({ quality: 85 }).toBuffer(), content_type: 'image/jpeg' };
}

router.post('/tactile-requests', auth.requireUser, receiveImage, async (req, res) => {
  try {
    const description = String(req.body?.description || '').trim();
    const additionalInfo = String(req.body?.additionalInfo || '').trim();
    if (!req.file) return fail(res, 400, 'Choose an image to send with your request.');
    if (!description) return fail(res, 400, 'Add a description of the image.');
    if (description.length > 20000) return fail(res, 400, 'The description is too long.');
    if (additionalInfo.length > 5000) return fail(res, 400, 'The additional information must be 5,000 characters or fewer.');

    let image;
    try {
      image = await prepareImage(req.file);
    } catch {
      return fail(res, 400, 'That file is not an image we can read. Use a PNG, JPEG or WebP image.');
    }

    const doc = await TactileRequest.create({
      user: req.user.id,
      description,
      additional_info: additionalInfo,
      image,
      estimated_completion_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    return res.status(201).json({ success: true, data: toJson(doc) });
  } catch (err) {
    console.error('Tactile request error:', err.message);
    return fail(res, 500, 'Your request could not be sent. Try again.');
  }
});

// Your requests, newest first. Admins can add ?all=true to see everyone's.
router.get('/tactile-requests', auth.requireUser, async (req, res) => {
  try {
    const all = req.user.isAdmin && req.query.all === 'true';
    const query = TactileRequest.find(all ? {} : { user: req.user.id }).sort({ request_date: -1 }).limit(500);
    if (all) query.populate('user', 'name email');
    const docs = await query;
    return res.json({ success: true, data: docs.map(toJson) });
  } catch (err) {
    console.error('List tactile requests error:', err.message);
    return fail(res, 500, 'Your requests could not be loaded. Try again.');
  }
});

router.get('/tactile-requests/:id/image', auth.requireUser, async (req, res) => {
  try {
    const doc = await findVisible(req, res, '+image.data');
    if (!doc) return;
    if (!doc.image?.data) return fail(res, 404, 'This request has no image.');
    res.set('Content-Type', doc.image.content_type);
    res.set('Cache-Control', 'private, max-age=3600');
    return res.send(doc.image.data);
  } catch (err) {
    console.error('Tactile image error:', err.message);
    return fail(res, 500, 'The image could not be loaded.');
  }
});

// Admins change the status and the expected completion date
router.patch('/tactile-requests/:id', auth.requireAdmin, async (req, res) => {
  try {
    const doc = await findVisible(req, res);
    if (!doc) return;
    const { status, estimatedCompletionDate } = req.body || {};
    if (status !== undefined) {
      if (!TactileRequest.STATUSES.includes(status)) {
        return fail(res, 400, `Status must be one of: ${TactileRequest.STATUSES.join(', ')}.`);
      }
      doc.status = status;
    }
    if (estimatedCompletionDate !== undefined) {
      const date = estimatedCompletionDate ? new Date(estimatedCompletionDate) : null;
      if (date && Number.isNaN(date.getTime())) return fail(res, 400, 'The completion date is not a valid date.');
      doc.estimated_completion_date = date;
    }
    await doc.save();
    await doc.populate('user', 'name email');
    return res.json({ success: true, data: toJson(doc) });
  } catch (err) {
    console.error('Update tactile request error:', err.message);
    return fail(res, 500, 'The request could not be updated. Try again.');
  }
});

// The person who made a request, or an admin, can delete it
router.delete('/tactile-requests/:id', auth.requireUser, async (req, res) => {
  try {
    const doc = await findVisible(req, res);
    if (!doc) return;
    await doc.deleteOne();
    return res.json({ success: true });
  } catch (err) {
    console.error('Delete tactile request error:', err.message);
    return fail(res, 500, 'The request could not be deleted. Try again.');
  }
});

module.exports = router;
