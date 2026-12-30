import { createHmac, timingSafeEqual } from 'crypto';
import { getEnv } from '../config/env';

const PHOTO_NAME = /places\/[\w-]+\/photos\/[\w-]+/;

function sign(photoName: string): string {
  return createHmac('sha256', getEnv().INTERNAL_API_SECRET)
    .update(`photo:${photoName}`)
    .digest('hex')
    .slice(0, 32);
}

/**
 * Link to a Google photo through this server, so Google's key is never in it.
 * Anyone can open the link, but only this server can make one.
 */
export function buildPhotoLink(photoName: string): string {
  const { RAILWAY_PUBLIC_DOMAIN, PORT } = getEnv();
  const base = RAILWAY_PUBLIC_DOMAIN ? `https://${RAILWAY_PUBLIC_DOMAIN}` : `http://localhost:${PORT}`;
  return `${base}/photos/${photoName}?s=${sign(photoName)}`;
}

/** Turn a saved link, whether to Google or to this server, into a current one. */
export function toPhotoLink(savedUrl: string | null): string | null {
  const photoName = savedUrl?.match(PHOTO_NAME)?.[0];
  return photoName ? buildPhotoLink(photoName) : savedUrl;
}

export function isValidPhotoLink(photoName: string, signature: string): boolean {
  if (photoName.match(PHOTO_NAME)?.[0] !== photoName) return false;
  const expected = Buffer.from(sign(photoName));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
