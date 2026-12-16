import mongoose from 'mongoose';

const seatHoldSchema = new mongoose.Schema(
  {
    screening: { type: mongoose.Schema.Types.ObjectId, ref: 'Screening', required: true },
    seat: { type: String, required: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// Only one hold per seat per screening. MongoDB refuses a second hold on the same seat.
seatHoldSchema.index({ screening: 1, seat: 1 }, { unique: true });

// MongoDB deletes a hold once its expiresAt time has passed (it checks about once a minute).
seatHoldSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// The collection is named seat_holds to match the team plan.
export default mongoose.model('SeatHold', seatHoldSchema, 'seat_holds');