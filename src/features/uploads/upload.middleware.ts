import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { AppError } from '../../shared/AppError';
import { detectImageType } from './imageType';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

// MULTER reads "multipart/form-data": the kind of request a browser sends when a form has a file in it.
// express.json() cannot read those, so without multer the file would be invisible to us.
//
// memoryStorage = keep the file in RAM as a Buffer, for a moment. We forward it to Cloudinary straight away.
// (That is fine for small files. The 5 MB limit below protects the memory of our server.)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 }, // too big -> multer stops reading and raises LIMIT_FILE_SIZE
  fileFilter: (_req, file, callback) => {
    // First, cheap check on what the browser CLAIMS the file is.
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      return callback(new AppError('Only JPEG, PNG or WebP images are allowed', 415));
    }
    callback(null, true);
  },
});

// Second, honest check: look inside the file. A virus renamed "cake.png" is rejected here.
function checkRealImage(req: Request, _res: Response, next: NextFunction) {
  if (!req.file) return next(); // no file sent: the controller decides if that is a problem
  const type = detectImageType(req.file.buffer);
  if (!type) throw new AppError('This file is not a real image', 400);
  req.file.mimetype = type.mime; // from now on, use the TRUE type
  next();
}

// Use it in a route AFTER authenticate: "who are you?" comes first, and only then do we accept a 5 MB file.
// The browser must send the file in a form field called "image".
export const uploadImage = [upload.single('image'), checkRealImage];
