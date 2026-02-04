import '../setup';
import { geocodeLocation } from '../../src/services/places.service';

const mockFetch = jest.fn();
global.fetch = mockFetch as any;

describe('Places Service', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should geocode location successfully', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        places: [
          {
            id: 'ChIJ_test123',
            displayName: {
              text: 'Ichiran Ramen Shibuya',
            },
            location: {
              latitude: 35.6595,
              longitude: 139.7004,
            },
            primaryType: 'restaurant',
            addressComponents: [
              {
                longText: 'Tokyo',
                types: ['locality'],
              },
              {
                longText: 'Japan',
                types: ['country'],
              },
            ],
          },
        ],
      }),
    });

    const result = await geocodeLocation('Ichiran Ramen', 'restaurant');

    expect(result).toEqual({
      name: 'Ichiran Ramen Shibuya',
      lat: 35.6595,
      lng: 139.7004,
      placeId: 'ChIJ_test123',
      category: 'gastronomia',
      city: 'Tokyo',
      country: 'Japan',
    });

    expect(mockFetch).toHaveBeenCalledWith(
      'https://places.googleapis.com/v1/places:searchText',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': 'test-google-places-key',
        }),
        body: JSON.stringify({
          textQuery: 'Ichiran Ramen restaurant',
          maxResultCount: 1,
        }),
      })
    );
  });

  it('should return null when no results', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        places: [],
      }),
    });

    const result = await geocodeLocation('Nonexistent Place');

    expect(result).toBeNull();
  });

  it('should return null on API error', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
    });

    const result = await geocodeLocation('Some Place');

    expect(result).toBeNull();
  });

  it('should extract city and country from addressComponents', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        places: [
          {
            id: 'ChIJ_paris',
            displayName: {
              text: 'Eiffel Tower',
            },
            location: {
              latitude: 48.8584,
              longitude: 2.2945,
            },
            primaryType: 'landmark',
            addressComponents: [
              {
                longText: 'Paris',
                types: ['locality', 'political'],
              },
              {
                longText: 'Île-de-France',
                types: ['administrative_area_level_1'],
              },
              {
                longText: 'France',
                types: ['country', 'political'],
              },
            ],
          },
        ],
      }),
    });

    const result = await geocodeLocation('Eiffel Tower');

    expect(result).toEqual({
      name: 'Eiffel Tower',
      lat: 48.8584,
      lng: 2.2945,
      placeId: 'ChIJ_paris',
      category: 'iconico',
      city: 'Paris',
      country: 'France',
    });
  });

  it('should handle missing addressComponents', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        places: [
          {
            id: 'ChIJ_minimal',
            displayName: {
              text: 'Some Place',
            },
            location: {
              latitude: 0,
              longitude: 0,
            },
            primaryType: 'other',
          },
        ],
      }),
    });

    const result = await geocodeLocation('Some Place');

    expect(result).toEqual({
      name: 'Some Place',
      lat: 0,
      lng: 0,
      placeId: 'ChIJ_minimal',
      category: 'iconico',
      city: undefined,
      country: undefined,
    });
  });
});
