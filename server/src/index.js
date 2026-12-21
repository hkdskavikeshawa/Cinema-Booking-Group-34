import mongoose from 'mongoose';
import { buildServer } from './server.js';

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is not set. Add it to server/.env');
}

const { server } = buildServer();

await mongoose.connect(process.env.MONGO_URL);
server.listen(4000, () => console.log('API listening on port 4000'));
