import '../setup';
import { buildApp } from '../../src/app';
import { FastifyInstance } from 'fastify';

// Mock all external services
jest.mock('../../src/services/supabase.service', () => ({
  getReelWithTrip: jest.fn().mockResolvedValue({
    id: 'reel-123',
    trip_id: 'trip-123',
    url: 'https://www.tiktok.com/@user/video/123',
    reel_type: 'single-day',
  }),
  validateTripOwnership: jest.fn().mockResolvedValue(true),
  findCachedLocationByName: jest.fn().mockResolvedValue(null),
  upsertLocation: jest.fn().mockResolvedValue('loc-123'),
  saveLocationExtraction: jest.fn().mockResolvedValue(undefined),
  getTripDestination: jest.fn().mockResolvedValue('Japan'),
  resetSupabaseClient: jest.fn(),
  // Unused mocks from other routes
  checkRejectedUrl: jest.fn().mockResolvedValue({ rejected: false }),
  checkMonthlyLimit: jest.fn().mockResolvedValue({
    allowed: true,
    used: 3,
    limit: 10,
  }),
  checkReelExistsInTrip: jest.fn().mockResolvedValue(false),
  createReel: jest.fn().mockResolvedValue({
    id: 'reel-123',
    trip_id: 'trip-123',
    url: 'https://www.tiktok.com/@user/video/123',
    processing_status: 'pending',
  }),
  updateReelStatus: jest.fn().mockResolvedValue(undefined),
  incrementReelCount: jest.fn().mockResolvedValue(undefined),
  cacheRejectedUrl: jest.fn().mockResolvedValue(undefined),
  findCompletedReelByUrl: jest.fn().mockResolvedValue(null),
  copyLocationExtractions: jest.fn().mockResolvedValue(undefined),
  getLocationsFromExtractions: jest.fn().mockResolvedValue([]),
}));

jest.mock('../../src/services/places.service', () => ({
  geocodeLocation: jest.fn().mockResolvedValue({
    name: 'Eiffel Tower',
    lat: 48.8584,
    lng: 2.2945,
    placeId: 'ChIJ_test_eiffel',
    category: 'iconico',
    city: 'Paris',
    country: 'France',
  }),
}));

// Import mocked services for type-safe assertions
const supabaseService = jest.requireMock(
  '../../src/services/supabase.service'
) as {
  getReelWithTrip: jest.Mock;
  validateTripOwnership: jest.Mock;
  findCachedLocationByName: jest.Mock;
  upsertLocation: jest.Mock;
  saveLocationExtraction: jest.Mock;
};

const placesService = jest.requireMock('../../src/services/places.service') as {
  geocodeLocation: jest.Mock;
};

const VALID_REEL_ID = '550e8400-e29b-41d4-a716-446655440000';
const VALID_USER_ID = '660e8400-e29b-41d4-a716-446655440000';

describe('POST /reels/:reelId/locations', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should return 400 on invalid reelId', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/reels/not-a-uuid/locations',
      payload: {
        name: 'Eiffel Tower',
        userId: VALID_USER_ID,
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('reelId must be a valid UUID');
  });

  it('should return 400 on missing name field', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/reels/${VALID_REEL_ID}/locations`,
      payload: {
        userId: VALID_USER_ID,
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('Validation failed');
    expect(res.json().details).toBeDefined();
  });

  it('should return 400 on empty name', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/reels/${VALID_REEL_ID}/locations`,
      payload: {
        name: '',
        userId: VALID_USER_ID,
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('Validation failed');
  });

  it('should return 400 on invalid userId', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/reels/${VALID_REEL_ID}/locations`,
      payload: {
        name: 'Eiffel Tower',
        userId: 'not-a-uuid',
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('Validation failed');
  });

  it('should return 400 on missing userId', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/reels/${VALID_REEL_ID}/locations`,
      payload: {
        name: 'Eiffel Tower',
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('Validation failed');
  });

  it('should return 404 when reel does not exist', async () => {
    supabaseService.getReelWithTrip.mockResolvedValueOnce(null);

    const res = await app.inject({
      method: 'POST',
      url: `/reels/${VALID_REEL_ID}/locations`,
      payload: {
        name: 'Eiffel Tower',
        userId: VALID_USER_ID,
      },
    });

    expect(res.statusCode).toBe(404);
    expect(res.json().error).toBe('Reel not found');
  });

  it('should return 403 when user does not own the trip', async () => {
    supabaseService.validateTripOwnership.mockResolvedValueOnce(false);

    const res = await app.inject({
      method: 'POST',
      url: `/reels/${VALID_REEL_ID}/locations`,
      payload: {
        name: 'Eiffel Tower',
        userId: VALID_USER_ID,
      },
    });

    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe('Access denied');
  });

  it('should return 422 when geocoding fails', async () => {
    placesService.geocodeLocation.mockResolvedValueOnce(null);

    const res = await app.inject({
      method: 'POST',
      url: `/reels/${VALID_REEL_ID}/locations`,
      payload: {
        name: 'NonExistentPlace',
        userId: VALID_USER_ID,
      },
    });

    expect(res.statusCode).toBe(422);
    expect(res.json().error).toContain('Could not find this location');
  });

  it('should return 201 on success with correct response shape', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/reels/${VALID_REEL_ID}/locations`,
      payload: {
        name: 'Eiffel Tower',
        userId: VALID_USER_ID,
      },
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();

    // Verify response structure
    expect(body.location).toBeDefined();
    expect(body.location.rawText).toBe('Eiffel Tower');
    expect(body.location.resolvedLocation).toBeDefined();
    expect(body.location.resolvedLocation.name).toBe('Eiffel Tower');
    expect(body.location.resolvedLocation.lat).toBe(48.8584);
    expect(body.location.resolvedLocation.lng).toBe(2.2945);
    expect(body.location.resolvedLocation.placeId).toBe('ChIJ_test_eiffel');
    expect(body.location.resolvedLocation.category).toBe('iconico');
    expect(body.location.resolvedLocation.city).toBe('Paris');
    expect(body.location.resolvedLocation.country).toBe('France');
  });

  it('should call upsertLocation and saveLocationExtraction on success', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/reels/${VALID_REEL_ID}/locations`,
      payload: {
        name: 'Eiffel Tower',
        userId: VALID_USER_ID,
      },
    });

    expect(res.statusCode).toBe(201);

    // Verify upsertLocation was called
    expect(supabaseService.upsertLocation).toHaveBeenCalledWith({
      name: 'Eiffel Tower',
      category: 'iconico',
      lat: 48.8584,
      lng: 2.2945,
      city: 'Paris',
      country: 'France',
      google_place_id: 'ChIJ_test_eiffel',
    });

    // Verify saveLocationExtraction was called
    expect(supabaseService.saveLocationExtraction).toHaveBeenCalledWith({
      reel_id: VALID_REEL_ID,
      raw_text: 'Eiffel Tower',
      resolved_location_id: 'loc-123',
    });
  });

  it('should use cached location when available', async () => {
    // Mock cached location
    supabaseService.findCachedLocationByName.mockResolvedValueOnce({
      name: 'Eiffel Tower',
      lat: 48.8584,
      lng: 2.2945,
      placeId: 'ChIJ_cached',
      category: 'iconico',
      city: 'Paris',
      country: 'France',
    });

    const res = await app.inject({
      method: 'POST',
      url: `/reels/${VALID_REEL_ID}/locations`,
      payload: {
        name: 'Eiffel Tower',
        userId: VALID_USER_ID,
      },
    });

    expect(res.statusCode).toBe(201);

    // Should not call geocodeLocation since cache hit
    expect(placesService.geocodeLocation).not.toHaveBeenCalled();

    // Should still upsert and save extraction
    expect(supabaseService.upsertLocation).toHaveBeenCalled();
    expect(supabaseService.saveLocationExtraction).toHaveBeenCalled();
  });

  it('should handle server errors gracefully', async () => {
    supabaseService.getReelWithTrip.mockRejectedValueOnce(
      new Error('Database connection failed')
    );

    const res = await app.inject({
      method: 'POST',
      url: `/reels/${VALID_REEL_ID}/locations`,
      payload: {
        name: 'Eiffel Tower',
        userId: VALID_USER_ID,
      },
    });

    expect(res.statusCode).toBe(500);
    expect(res.json().error).toBe('Database connection failed');
  });
});
