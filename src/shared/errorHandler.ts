import type { NextFunction, Request, Response } from 'express';
import { AppError } from './AppError';

// Express knows this is an error handler because it has FOUR parameters.
// Any error thrown anywhere in the app ends up here.
export function errorHandler(error: any, _req: Request, res: Response, _next: NextFunction) {
  // 1. An error we threw on purpose: send its message and status.
  if (error instanceof AppError) {
    return res.status(error.status).json({
      success: false,
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
    });
  }

  // 2. MongoDB refused a duplicate value (for example the same email twice).
  if (error.code === 11000) {
    return res.status(409).json({ success: false, message: 'This value already exists' });
  }

  // 3. The client sent broken JSON.
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid JSON' });
  }

  // 4. multer (the file-upload helper) refused the file: too big, or the wrong form field.
  if (error.name === 'MulterError') {
    const tooBig = error.code === 'LIMIT_FILE_SIZE';
    return res.status(tooBig ? 413 : 400).json({
      success: false,
      message: tooBig ? 'The image is too large (maximum 5 MB)' : 'Send exactly one file, in the "image" field',
    });
  }

  // 5. Anything else is OUR bug. Log it for us, hide the details from the client.
  console.error(error);
  res.status(500).json({ success: false, message: 'Something went wrong' });
}
