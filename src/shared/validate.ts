import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { AppError } from './AppError';

// validate(schema) makes a middleware that checks req.body BEFORE the controller runs.
export function validate(schema: ZodType) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body); // check the body against the rules
    if (!result.success) {
      // Build a friendly list: which field is wrong, and why.
      const problems = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      throw new AppError('Validation failed', 422, problems);
    }
    req.body = result.data; // replace the body with the cleaned version
    next(); // continue to the controller
  };
}
