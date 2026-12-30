import {
  getFreshPhotoUrls,
  resetPlacePhotosClient,
  LocationWithPhoto,
} from '../../src/services/place-photos.service';
import { listTripPlaces, resetTripPlacesClient } from '../../src/services/trip-places.service';

const mockFrom = jest.fn();

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({ from: mockFrom })),
}));

jest.mock('../../src/config/env', () => ({
  getEnv: jest.fn(() => ({
    SUPABASE_URL: 'https://test.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'test-key',
    GOOGLE_PLACES_API_KEY: 'test-places-key',
    INTERNAL_API_SECRET: 'test-secret',
    RAILWAY_PUBLIC_DOMAIN: 'api.test',
  })),
}));

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

const location = (overrides: Partial<LocationWithPhoto> = {}): LocationWithPhoto => ({
  id: 'loc-1',
  google_place_id: 'place-1',
  photo_url: 'https://old-photo',
  cached_at: daysAgo(300),
  ...overrides,
});

const googleAnswers = (status: number, body: unknown = {}) =>
  ({ ok: status === 200, status, json: async () => body }) as Response;

describe('place photos', () => {
  const mockFetch = jest.fn();
  const mockUpdate = jest.fn();
  const mockUpdateEq = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    resetPlacePhotosClient();
    resetTripPlacesClient();
    global.fetch = mockFetch;
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockUpdateEq.mockResolvedValue({ error: null });
    mockUpdate.mockReturnValue({ eq: mockUpdateEq });
    mockFrom.mockReturnValue({ update: mockUpdate });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('renews an old photo with the free request and saves it', async () => {
    mockFetch.mockResolvedValue(googleAnswers(200, { photos: [{ name: 'places/place-1/photos/new' }] }));

    const urls = await getFreshPhotoUrls([location()]);

    expect(urls.get('loc-1')).toContain('https://api.test/photos/places/place-1/photos/new?s=');
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toBe('https://places.googleapis.com/v1/places/place-1');
    expect(options.headers['X-Goog-FieldMask']).toBe('id,photos');
    expect(mockUpdate).toHaveBeenCalledWith({
      photo_url: urls.get('loc-1'),
      cached_at: expect.any(String),
    });
    expect(mockUpdateEq).toHaveBeenCalledWith('id', 'loc-1');
  });

  it('leaves recent photos alone', async () => {
    const urls = await getFreshPhotoUrls([location({ cached_at: daysAgo(5) })]);

    expect(urls.get('loc-1')).toBe('https://old-photo');
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('asks once for a location that appears twice', async () => {
    mockFetch.mockResolvedValue(googleAnswers(200, { photos: [{ name: 'places/place-1/photos/new' }] }));

    await getFreshPhotoUrls([location(), location()]);

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['has no photos', googleAnswers(200, {})],
    ['no longer exists', googleAnswers(404)],
  ])('removes the photo when the place %s', async (_case, answer) => {
    mockFetch.mockResolvedValue(answer);

    const urls = await getFreshPhotoUrls([location()]);

    expect(urls.get('loc-1')).toBeNull();
    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({ photo_url: null }));
  });

  it('keeps the current photo and tries again later when Google fails', async () => {
    mockFetch.mockResolvedValueOnce(googleAnswers(500)).mockRejectedValueOnce(new Error('timeout'));

    const urls = await getFreshPhotoUrls([location(), location({ id: 'loc-2' })]);

    expect(urls.get('loc-1')).toBe('https://old-photo');
    expect(urls.get('loc-2')).toBe('https://old-photo');
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('shows the new photo even if saving it fails', async () => {
    mockFetch.mockResolvedValue(googleAnswers(200, { photos: [{ name: 'places/place-1/photos/new' }] }));
    mockUpdateEq.mockResolvedValue({ error: { message: 'down' } });

    const urls = await getFreshPhotoUrls([location()]);

    expect(urls.get('loc-1')).toContain('photos/new');
  });

  it('lists the places of a trip with the renewed photo', async () => {
    mockFetch.mockResolvedValue(googleAnswers(200, { photos: [{ name: 'places/place-1/photos/new' }] }));
    const { id: _id, ...savedLocation } = location();
    const row = { id: 'tp-1', location_id: 'loc-1', location: { name: 'Siena', ...savedLocation } };
    const order = jest.fn().mockResolvedValue({ data: [row], error: null });
    const select = jest.fn(() => ({ eq: () => ({ is: () => ({ order }) }) }));
    mockFrom.mockReturnValue({ select, update: mockUpdate });

    const [place] = await listTripPlaces('trip-1');

    expect(place.location.name).toBe('Siena');
    expect(place.location.photo_url).toContain('photos/new');
    expect(place.location).not.toHaveProperty('cached_at');
  });
});
