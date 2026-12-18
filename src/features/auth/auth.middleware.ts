import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../shared/AppError';
import { TokenService } from './token.service';

// Tell TypeScript that a request may have a "user" attached to it.
declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: string };
    }
  }
}

// AUTHENTICATION: "who are you?" Checks the ACCESS token in the Authorization header.
export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization; // looks like: "Bearer eyJhbGci..."
  if (!header || !header.startsWith('Bearer ')) {
    throw new AppError('Please log in first', 401);
  }

  const token = header.slice(7); // remove the 7 characters of "Bearer "
  req.user = TokenService.verifyAccessToken(token); // throws a 401 if the token is fake or expired
  next(); // go to the next step
}

// AUTHORIZATION: "are you allowed?" Usage: authorize('admin')
export function authorize(...allowedRoles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      throw new AppError('You are not allowed to do this', 403);
    }
    next();
  };
}
