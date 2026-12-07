/* The WebP encoding step of add-album, in its own module so the "never fits"
 * branch can be tested with a tiny byte limit. */
import sharp from 'sharp';
import { renameSync, rmSync, statSync } from 'node:fs';
import { MAX_BYTES, QUALITY } from './photo-rules.mjs';

/** Saves `file` as a WebP of at most `maxSide` px at `out`, lowering the
 * quality (down to 50), then the long side (down to half), until it fits
 * `maxBytes`; returns the quality and side used. Returns null when even that
 * is too big. The attempts go to a scratch file next to `out`, which only
 * replaces `out` once one fits: a file already at `out` (a cover replaced with
 * --force) is left as it was on a failure, or when sharp throws. */
export async function savePhoto(file, out, maxSide, maxBytes = MAX_BYTES) {
  const part = `${out}.part`;
  try {
    for (let side = maxSide; side >= maxSide / 2; side = Math.round(side * 0.85))
      for (let quality = QUALITY; quality >= 50; quality -= 10) {
        await sharp(file)
          .rotate()
          .resize(side, side, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality, effort: 6 })
          .toFile(part);
        if (statSync(part).size <= maxBytes) {
          renameSync(part, out);
          return { quality, side };
        }
      }
    return null;
  } finally {
    rmSync(part, { force: true });
  }
}
