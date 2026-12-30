import { canonicalizeReelUrl } from '../../src/utils/reel-url';
import { ProcessReelRequestSchema } from '../../src/types/api.types';

describe('canonicalizeReelUrl', () => {
  const reel = 'https://www.instagram.com/reel/DFcpo4AIuZC/';

  it.each([
    'https://www.instagram.com/reel/DFcpo4AIuZC/?igsh=MWVlbDBpYnhqZDVpNg==',
    'https://www.instagram.com/reel/DFcpo4AIuZC/?dmpr=MTQ4bXpkcjk5c3M5MQ==',
    'https://www.instagram.com/reel/DFcpo4AIuZC',
    'http://instagram.com/reel/DFcpo4AIuZC/#comments',
  ])('gives every share of an Instagram reel the same link: %s', (url) => {
    expect(canonicalizeReelUrl(url)).toBe(reel);
  });

  it('keeps the capital letters of the reel code, which identify it', () => {
    expect(canonicalizeReelUrl('https://www.instagram.com/p/AbCdEf/?img_index=2')).toBe(
      'https://www.instagram.com/p/AbCdEf/'
    );
  });

  it.each([
    ['https://www.tiktok.com/@nom_life/video/7478377594002410782?is_from_webapp=1', 'https://www.tiktok.com/@nom_life/video/7478377594002410782'],
    ['https://vm.tiktok.com/ZMDrscF1E/', 'https://vm.tiktok.com/ZMDrscF1E/'],
  ])('keeps the path of TikTok links: %s', (url, expected) => {
    expect(canonicalizeReelUrl(url)).toBe(expected);
  });

  it('is applied when the request is validated', () => {
    const tripId = '3b241101-e2bb-4255-8caf-4136c566a962';
    expect(ProcessReelRequestSchema.parse({ url: `${reel}?igsh=abc`, tripId }).url).toBe(reel);
    expect(ProcessReelRequestSchema.safeParse({ url: 'https://example.com/reel/1', tripId }).success).toBe(false);
    expect(ProcessReelRequestSchema.safeParse({ url: 'no es un link', tripId }).success).toBe(false);
  });
});
