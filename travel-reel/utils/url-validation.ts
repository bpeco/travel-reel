// TikTok and Instagram URL patterns (matching backend regexes)
const TIKTOK_REGEX = /^https?:\/\/(www\.|vm\.|vt\.)?tiktok\.com\/.+/i;
const INSTAGRAM_REGEX = /^https?:\/\/(www\.)?instagram\.com\/(reel|p)\/.+/i;

export type ReelPlatform = 'tiktok' | 'instagram';

export function isValidReelUrl(url: string): boolean {
  return TIKTOK_REGEX.test(url) || INSTAGRAM_REGEX.test(url);
}

export function getUrlPlatform(url: string): ReelPlatform | null {
  if (TIKTOK_REGEX.test(url)) return 'tiktok';
  if (INSTAGRAM_REGEX.test(url)) return 'instagram';
  return null;
}

export function getUrlValidationError(url: string): string | null {
  if (!url.trim()) {
    return 'Please enter a URL';
  }

  try {
    new URL(url);
  } catch {
    return 'Please enter a valid URL';
  }

  if (!isValidReelUrl(url)) {
    return 'URL must be from TikTok or Instagram';
  }

  return null;
}
