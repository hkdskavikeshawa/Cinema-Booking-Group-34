import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';

// A rule violation with an HTTP status, such as "seat taken" (409).
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function handleError(res, err) {
  if (err.status) return res.status(err.status).json({ error: err.message });
  if (err.code === 11000) return res.status(409).json({ error: 'That value already exists' });
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(400).json({ error: err.message });
  }
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong' });
}

const staffOnly = [requireAuth, requireRole('staff')];

// Builds the standard routes for one collection:
//   GET    /      list (public, or staff only when publicRead is false)
//   POST   /      create (staff only)
//   PUT    /:id   update (staff only)
//   DELETE /:id   delete (staff only)
// prepare(body, id) cleans or checks the data before it is saved. It returns the data to save.
// populate lists the fields to replace with the full document they point to.
export function makeCrudRouter(Model, { publicRead = true, populate = [], prepare = async (body) => body } = {}) {
  const router = Router();
  const readGuard = publicRead ? [] : staffOnly;

  router.get('/', ...readGuard, async (req, res) => {
    try {
      let query = Model.find().sort({ createdAt: 1 });
      for (const path of populate) query = query.populate(path);
      res.json(await query);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/', ...staffOnly, async (req, res) => {
    try {
      const doc = await Model.create(await prepare(req.body));
      res.status(201).json(doc);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.put('/:id', ...staffOnly, async (req, res) => {
    try {
      const data = await prepare(req.body, req.params.id);
      const doc = await Model.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });
      if (!doc) return res.status(404).json({ error: 'Not found' });
      res.json(doc);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/:id', ...staffOnly, async (req, res) => {
    try {
      const doc = await Model.findByIdAndDelete(req.params.id);
      if (!doc) return res.status(404).json({ error: 'Not found' });
      res.json({ ok: true });
    } catch (err) {
      handleError(res, err);
    }
  });

  return router;
}