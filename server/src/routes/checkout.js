
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { handleError, HttpError } from './crud.js';
import { quoteOrder } from '../services/pricing.js';

const router = Router();

// Only authenticated users can access checkout.
router.use(requireAuth);

// Calculate the checkout price without saving a booking.
router.post('/quote', async (req, res) => {
  try {
    const {
      screeningId,
      seats,
      snacks,
      promoCode,
    } = req.body ?? {};

    // Validate the number of selected seats.
    if (
      !Array.isArray(seats) ||
      seats.length === 0 ||
      seats.length > 10
    ) {
      throw new HttpError(
        400,
        'Choose between 1 and 10 seats'
      );
    }

    // Calculate the price using server-side data.
    const quote = await quoteOrder({
      screeningId,
      seatCount: seats.length,
      snacks,
      promoCode,
    });

    res.json(quote);
  } catch (err) {
    handleError(res, err);
  }
});

export default router;
