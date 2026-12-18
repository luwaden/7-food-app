import { randomBytes } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env';
import { AppError } from '../../shared/AppError';
import { detectImageType } from './imageType';
import type { ImageStorage, StoredImage } from './imageStorage';

// The offline stand-in for Cloudinary: files go into the ./uploads folder and app.ts serves them at /uploads.
// Good for learning and tests. NOT for production: a server's disk is wiped when it is rebuilt or replaced.
export class LocalImageStorage implements ImageStorage {
  async save(buffer: Buffer, folder: string): Promise<StoredImage> {
    const type = detectImageType(buffer);
    if (!type) throw new AppError('This file is not a real image', 400);

    // NEVER use the uploaded file's own name: it could be "../../app.ts". We invent a random one.
    const fileName = `${randomBytes(12).toString('hex')}.${type.ext}`;
    await mkdir(path.join(env.UPLOAD_DIR, folder), { recursive: true });
    await writeFile(path.join(env.UPLOAD_DIR, folder, fileName), buffer);

    return { url: `${env.PUBLIC_URL}/uploads/${folder}/${fileName}`, publicId: `${folder}/${fileName}` };
  }

  async remove(publicId: string): Promise<void> {
    const root = path.resolve(env.UPLOAD_DIR);
    const file = path.resolve(root, publicId);
    if (!file.startsWith(root + path.sep)) return; // never delete anything outside the uploads folder
    await rm(file, { force: true });
  }
}
