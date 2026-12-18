import mongoose from 'mongoose';
import { env } from './env';

// Connect to MongoDB. We call this once, when the server starts.
export async function connectDatabase(): Promise<void> {
  await mongoose.connect(env.MONGO_URI); // wait until the connection is ready
  console.log('MongoDB connected');
}
