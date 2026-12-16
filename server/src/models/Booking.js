import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    screening: { type: mongoose.Schema.Types.ObjectId, ref: 'Screening', required: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    seats: { type: [String], required: true },
    snacks: [
      {
        name: String,
        price: Number,
        quantity: { type: Number, min: 1 },
      },
    ],
    total: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'cancelled'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

export default mongoose.model('Booking', bookingSchema);