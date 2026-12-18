// Every real image file starts with a few fixed bytes, like a stamp on the first page ("magic bytes").
// The file NAME and the "Content-Type" header are written by the person uploading, so they can lie.
// The first bytes of the file itself cannot lie, so we read those.
export type ImageType = { mime: string; ext: string };

export function detectImageType(buffer: Buffer): ImageType | null {
  // JPEG starts with FF D8 FF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  // PNG starts with 89 50 4E 47 0D 0A 1A 0A  (the letters "PNG" are inside)
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: 'image/png', ext: 'png' };
  }
  // WebP starts with "RIFF", then 4 size bytes, then "WEBP"
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null; // not an image we accept
}
