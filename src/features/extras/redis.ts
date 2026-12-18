import Redis from 'ioredis';
import { env } from '../../config/env';

// Redis is OPTIONAL. If REDIS_URL is empty in .env, redis is null and the extras do nothing.
// The app must never break just because Redis is missing.
export const redis = env.REDIS_URL
  ? new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1, // give up on a command quickly...
      commandTimeout: 500, // ...never wait more than half a second
    })
  : null;

redis?.on('error', (error) => console.warn('Redis problem:', error.message));
