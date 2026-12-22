import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    screening: { type: mongoose.Schema.Types.ObjectId, ref: 'Screening', required: true },
    // The customer's account. Empty for a walk-in booking made by staff.
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    // A walk-in customer with no account: staff type their name and email, and a phone number if given.
    guest: {
      name: { type: String, trim: true, maxlength: 80 },
      email: { type: String, trim: true, lowercase: true, maxlength: 120 },
      phone: { type: String, trim: true, maxlength: 30 },
    },
    seats: { type: [String], required: true },
    snacks: [
      {
       snack: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Snack',
    },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
      },
    ],
    promoCode: { type: String, default: null },
seatsTotal: { type: Number, min: 0, default: 0 },
snacksTotal: { type: Number, min: 0, default: 0 },
discount: { type: Number, min: 0, default: 0 },
total: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'cancelled'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

// Every booking belongs to someone: a customer account, or a walk-in guest with a name.
bookingSchema.pre('validate', function checkOwner() {
  if (!this.customer && !this.guest?.name) {
    this.invalidate('customer', 'A booking needs a customer account or a walk-in name');
  }
});

export default mongoose.model('Booking', bookingSchema);