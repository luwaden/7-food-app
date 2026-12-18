import { redis } from './redis';

// Cache = a quick note on the kitchen whiteboard, so we do not walk to the pantry (MongoDB) every time.
// All three functions do nothing, quietly, if Redis is off or broken.

export async function getCached(key: string): Promise<any | null> {
  if (!redis) return null;
  try {
    const text = await redis.get(key);
    return text ? JSON.parse(text) : null; // Redis stores text, so we convert back to an object
  } catch {
    return null;
  }
}

export async function setCached(key: string, value: unknown, seconds: number): Promise<void> {
  if (!redis) return;
  try {
    await redis.set(key, JSON.stringify(value), 'EX', seconds); // EX = delete after this many seconds
  } catch {
    // ignore: the cache is only a bonus
  }
}

export async function removeCached(key: string): Promise<void> {
  if (!redis) return;
  try {
    await redis.del(key);
  } catch {
    // ignore
  }
}
