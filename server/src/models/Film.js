import mongoose from 'mongoose';

const filmSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    genre: { type: String, default: '', trim: true },
    durationMinutes: { type: Number, required: true, min: 1 },
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('Film', filmSchema);