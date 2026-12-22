import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

export async function connectDatabase(uri = env.MONGO_URI): Promise<void> {
  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
    logger.info({ db: mongoose.connection.name }, 'MongoDB connected');
  } catch (err) {
    logger.fatal({ err }, 'MongoDB unreachable');
    throw err;
  }
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
