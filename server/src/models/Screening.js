import mongoose from 'mongoose';

const screeningSchema = new mongoose.Schema(
  {
    film: { type: mongoose.Schema.Types.ObjectId, ref: 'Film', required: true },
    screen: { type: mongoose.Schema.Types.ObjectId, ref: 'Screen', required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    price: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

// Makes the clash check fast: "is this screen busy at this time?"
screeningSchema.index({ screen: 1, startsAt: 1 });

export default mongoose.model('Screening', screeningSchema);