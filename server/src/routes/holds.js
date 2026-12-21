import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { handleError } from './crud.js';
import { holdSeats, releaseSeats, seatMap } from '../services/seats.js';
import { broadcastSeats } from '../realtime.js';

const router = Router();
router.use(requireAuth);

// The seat map for one screening: free, mine, held, booked or yours.
router.get('/:screeningId', async (req, res) => {
  try {
    res.json(await seatMap({ screeningId: req.params.screeningId, customerId: req.user.id }));
  } catch (err) {
    handleError(res, err);
  }
});

// Hold seats. Everyone watching the screening is told which seats were held.
router.post('/', async (req, res) => {
  try {
    const { screeningId, seats } = req.body ?? {};
    const hold = await holdSeats({ screeningId, customerId: req.user.id, seats });
    broadcastSeats(req.app.get('io'), screeningId, 'seat-held', seats);
    res.status(201).json(hold);
  } catch (err) {
    handleError(res, err);
  }
});

// Release my holds. Other people's holds cannot be released from here.
router.post('/release', async (req, res) => {
  try {
    const { screeningId, seats } = req.body ?? {};
    const released = await releaseSeats({ screeningId, customerId: req.user.id, seats });
    if (released.length > 0) {
      broadcastSeats(req.app.get('io'), screeningId, 'seat-released', released);
    }
    res.json({ screeningId, released });
  } catch (err) {
    handleError(res, err);
  }
});

export default router;
