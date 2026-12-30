import '../setup';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app';
import { resetEnv } from '../../src/config/env';
import { buildPhotoLink, toPhotoLink } from '../../src/utils/photo-link';

const NAME = `places/ChIJ_abc-1/photos/${'Af18TIqv-Y_m'.repeat(35)}`;
const PHOTO = 'https://lh3.googleusercontent.com/photo';
const path = (link: string) => link.replace('https://api.test', '');

describe('photo links', () => {
  let app: FastifyInstance;
  const mockFetch = jest.fn();
  const originalFetch = global.fetch;

  beforeAll(async () => {
    process.env.RAILWAY_PUBLIC_DOMAIN = 'api.test';
    resetEnv();
    app = await buildApp();
  });

  afterAll(async () => {
    delete process.env.RAILWAY_PUBLIC_DOMAIN;
    resetEnv();
    await app.close();
  });

  beforeEach(() => {
    mockFetch.mockReset();
    global.fetch = mockFetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  const google = (status: number, body: object) => new Response(JSON.stringify(body), { status });

  it('never contain the Google key, also for links saved before', () => {
    const link = buildPhotoLink(NAME);
    const saved = `https://places.googleapis.com/v1/${NAME}/media?maxHeightPx=400&maxWidthPx=400&key=test-google-places-key`;
    expect(link).toContain(`https://api.test/photos/${NAME}?s=`);
    expect(link).not.toContain('test-google-places-key');
    expect(toPhotoLink(saved)).toBe(link);
    expect(toPhotoLink(link)).toBe(link);
    expect(toPhotoLink(null)).toBeNull();
  });

  it('lead to the photo, sending the key to Google only in a header', async () => {
    mockFetch.mockResolvedValue(google(200, { photoUri: PHOTO }));
    const response = await app.inject({ method: 'GET', url: path(buildPhotoLink(NAME)) });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(PHOTO);
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toContain(`https://places.googleapis.com/v1/${NAME}/media?`);
    expect(url).not.toContain('key');
    expect(options.headers['X-Goog-Api-Key']).toBe('test-google-places-key');
  });

  it.each([
    ['without a signature', `/photos/${NAME}`],
    ['with a made-up signature', `/photos/${NAME}?s=${'0'.repeat(32)}`],
    ['with the signature of another photo', `/photos/places/x/photos/y${path(buildPhotoLinkFor()).slice(-35)}`],
    ['to something that is not a photo', `/photos/places:searchText?s=${'0'.repeat(32)}`],
  ])('are rejected %s, without asking Google', async (_name, url) => {
    const response = await app.inject({ method: 'GET', url });
    expect(response.statusCode).toBe(404);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it.each([
    ['the photo expired', 400, { error: { message: 'The photo resource in the request is invalid.' } }, 404],
    ['the key is wrong', 400, { error: { details: [{ reason: 'API_KEY_INVALID' }] } }, 502],
    ['Google fails', 500, {}, 502],
  ])('answer with an error when %s', async (_name, status, body, expected) => {
    mockFetch.mockResolvedValue(google(status, body));
    const response = await app.inject({ method: 'GET', url: path(buildPhotoLink(NAME)) });
    expect(response.statusCode).toBe(expected);
  });
});

function buildPhotoLinkFor(): string {
  process.env.RAILWAY_PUBLIC_DOMAIN = 'api.test';
  return buildPhotoLink(NAME);
}
