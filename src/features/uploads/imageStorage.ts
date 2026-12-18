import { env } from '../../config/env';
import { CloudinaryImageStorage } from './cloudinary.storage';
import { LocalImageStorage } from './local.storage';

// What we keep in our database about a stored image: where to SHOW it, and how to FIND it again (to delete it).
export type StoredImage = { url: string; publicId: string };

// Where do the image files really live? That is a detail. The rest of the app only knows these two jobs.
export interface ImageStorage {
  save(buffer: Buffer, folder: string): Promise<StoredImage>;
  remove(publicId: string): Promise<void>;
}

// No Cloudinary settings in .env? Save the files in a local folder, so the class works offline.
export const imageStorage: ImageStorage = env.CLOUDINARY_CLOUD_NAME ? new CloudinaryImageStorage() : new LocalImageStorage();
