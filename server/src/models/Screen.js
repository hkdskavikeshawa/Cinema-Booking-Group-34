import mongoose from 'mongoose';

const screenSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    // One entry per row, for example { row: 'A', seats: 10 }.
    layout: [
      {
        row: { type: String, required: true },
        seats: { type: Number, required: true, min: 1 },
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model('Screen', screenSchema);