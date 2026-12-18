import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../shared/AppError';
import { redis } from './redis';

// rateLimit('login', 5, 60) = allow 5 requests per 60 seconds for each IP address.
// skipPaths = URLs that are never limited. The payment gateway sends its messages from a few addresses,
// and blocking one of them would mean a customer paid and we never heard about it.
export function rateLimit(name: string, maxRequests: number, windowSeconds: number, skipPaths: string[] = []) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    if (!redis) return next(); // Redis is off: do nothing
    if (skipPaths.includes(req.path)) return next(); // a URL we never limit

    // All requests in the same time window share one counter key.
    const windowNumber = Math.floor(Date.now() / 1000 / windowSeconds); // Date.now() is in milliseconds
    const key = `rate:${name}:${req.ip}:${windowNumber}`;

    let count = 0;
    try {
      count = await redis.incr(key); // add 1 to the counter and read it
      if (count === 1) {
        await redis.expire(key, windowSeconds); // the counter deletes itself after the window
      }
    } catch {
      return next(); // Redis is broken: let the request through
    }

    if (count > maxRequests) {
      throw new AppError('Too many requests. Please wait a moment.', 429);
    }
    next();
  };
}
