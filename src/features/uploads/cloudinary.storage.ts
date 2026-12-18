import { v2 as cloudinary } from 'cloudinary';
import { env } from '../../config/env';
import { AppError } from '../../shared/AppError';
import type { ImageStorage, StoredImage } from './imageStorage';

// CLOUDINARY is a company that stores images for us, makes them fast to load all over the world (a CDN),
// and can resize them. Our server only keeps a link. (Analogy: a warehouse + delivery company for pictures.)
// Free account: https://cloudinary.com  -> Dashboard shows the three values below.
cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET, // a SECRET: only on the server, never in the frontend
  secure: true, // https links
});

export class CloudinaryImageStorage implements ImageStorage {
  // Send a Buffer to Cloudinary. upload_stream gives us a "pipe": we write the bytes into it and call .end().
  save(buffer: Buffer, folder: string): Promise<StoredImage> {
    return new Promise((resolve, reject) => {
      const pipe = cloudinary.uploader.upload_stream(
        {
          folder: `7foods/${folder}`, // like a folder on a hard drive
          resource_type: 'image',
          // Shrink BEFORE storing: never wider than 1200px, and let Cloudinary pick a smaller file format and quality.
          transformation: [{ width: 1200, crop: 'limit' }, { quality: 'auto', fetch_format: 'auto' }],
        },
        (error, result) => {
          if (error || !result) return reject(new AppError('The image service is not available right now', 502));
          resolve({ url: result.secure_url, publicId: result.public_id }); // public_id = the picture's name on Cloudinary
        },
      );
      pipe.end(buffer);
    });
  }

  // Delete by public_id. If Cloudinary is down we only log it: a leftover picture is better than a broken request.
  async remove(publicId: string): Promise<void> {
    try {
      await cloudinary.uploader.destroy(publicId);
    } catch (error) {
      console.warn('Could not delete image from Cloudinary:', publicId, error);
    }
  }
}
