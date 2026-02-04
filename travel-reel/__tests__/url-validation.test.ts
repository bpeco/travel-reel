import {
  isValidReelUrl,
  getUrlPlatform,
  getUrlValidationError,
} from '../utils/url-validation';

describe('isValidReelUrl', () => {
  it('accepts standard TikTok URLs', () => {
    expect(isValidReelUrl('https://www.tiktok.com/@user/video/123')).toBe(true);
  });

  it('accepts vm.tiktok.com short URLs', () => {
    expect(isValidReelUrl('https://vm.tiktok.com/ZMDrscF1E/')).toBe(true);
  });

  it('accepts vt.tiktok.com short URLs', () => {
    expect(isValidReelUrl('https://vt.tiktok.com/abc123/')).toBe(true);
  });

  it('accepts Instagram reel URLs', () => {
    expect(isValidReelUrl('https://www.instagram.com/reel/ABC123/')).toBe(true);
  });

  it('accepts Instagram post URLs', () => {
    expect(isValidReelUrl('https://www.instagram.com/p/ABC123/')).toBe(true);
  });

  it('accepts http URLs', () => {
    expect(isValidReelUrl('http://www.tiktok.com/@user/video/123')).toBe(true);
  });

  it('rejects YouTube URLs', () => {
    expect(isValidReelUrl('https://www.youtube.com/watch?v=abc')).toBe(false);
  });

  it('rejects random URLs', () => {
    expect(isValidReelUrl('https://example.com')).toBe(false);
  });

  it('rejects empty string', () => {
    expect(isValidReelUrl('')).toBe(false);
  });

  it('rejects plain text', () => {
    expect(isValidReelUrl('not a url')).toBe(false);
  });

  it('rejects Instagram profile URLs (not reel/post)', () => {
    expect(isValidReelUrl('https://www.instagram.com/user123/')).toBe(false);
  });
});

describe('getUrlPlatform', () => {
  it('detects TikTok', () => {
    expect(getUrlPlatform('https://www.tiktok.com/@user/video/123')).toBe('tiktok');
  });

  it('detects TikTok short URLs', () => {
    expect(getUrlPlatform('https://vm.tiktok.com/ZMDrscF1E/')).toBe('tiktok');
  });

  it('detects Instagram', () => {
    expect(getUrlPlatform('https://www.instagram.com/reel/ABC123/')).toBe('instagram');
  });

  it('returns null for unknown URLs', () => {
    expect(getUrlPlatform('https://example.com')).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(getUrlPlatform('')).toBeNull();
  });
});

describe('getUrlValidationError', () => {
  it('returns error for empty string', () => {
    expect(getUrlValidationError('')).toBe('Please enter a URL');
  });

  it('returns error for whitespace only', () => {
    expect(getUrlValidationError('   ')).toBe('Please enter a URL');
  });

  it('returns error for invalid URL format', () => {
    expect(getUrlValidationError('not-a-url')).toBe('Please enter a valid URL');
  });

  it('returns error for non-TikTok/Instagram URL', () => {
    expect(getUrlValidationError('https://example.com')).toBe(
      'URL must be from TikTok or Instagram'
    );
  });

  it('returns null for valid TikTok URL', () => {
    expect(
      getUrlValidationError('https://www.tiktok.com/@user/video/123')
    ).toBeNull();
  });

  it('returns null for valid Instagram URL', () => {
    expect(
      getUrlValidationError('https://www.instagram.com/reel/ABC123/')
    ).toBeNull();
  });
});
