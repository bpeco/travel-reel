import '../setup';
import { buildApp } from '../../src/app';
import { FastifyInstance } from 'fastify';
import { authMiddleware } from '../../src/middleware/auth';

// Mock all external services so routes can register
jest.mock('../../src/services/supabase.service', () => ({
  checkRejectedUrl: jest.fn(),
  checkAIConsent: jest.fn(),
  checkMonthlyLimit: jest.fn(),
  validateTripOwnership: jest.fn(),
  checkReelExistsInTrip: jest.fn(),
  createReel: jest.fn(),
  linkReelToTrip: jest.fn(),
  updateReelStatus: jest.fn(),
  updateReelType: jest.fn(),
  updateRecommendedStart: jest.fn(),
  incrementReelCount: jest.fn(),
  cacheRejectedUrl: jest.fn(),
  findCachedLocationByName: jest.fn(),
  upsertLocation: jest.fn(),
  saveReelLocation: jest.fn(),
  findCompletedReelByUrl: jest.fn(),
  getLocationsFromReel: jest.fn(),
  getReelWithTrip: jest.fn(),
  validateReelAccess: jest.fn(),
  getTripDestination: jest.fn(),
  resetSupabaseClient: jest.fn(),
}));

jest.mock('../../src/services/ytdlp.service', () => ({
  downloadAudio: jest.fn(),
  downloadVideo: jest.fn(),
  checkYtdlpInstalled: jest.fn(),
}));

jest.mock('../../src/services/whisper.service', () => ({
  transcribeAudio: jest.fn(),
  resetWhisperClient: jest.fn(),
}));

jest.mock('../../src/services/classification.service', () => ({
  classifyReel: jest.fn(),
  resetClassificationClient: jest.fn(),
}));

jest.mock('../../src/services/location-extraction.service', () => ({
  extractLocations: jest.fn(),
}));

jest.mock('../../src/services/places.service', () => ({
  geocodeLocation: jest.fn(),
}));

jest.mock('../../src/services/vision.service', () => ({
  extractFrames: jest.fn(),
  extractOverlayText: jest.fn(),
  resetVisionClient: jest.fn(),
}));

jest.mock('../../src/services/itinerary.service', () => ({
  createItinerary: jest.fn(),
  createConfirmedItinerary: jest.fn(),
  getItinerary: jest.fn(),
  getItinerariesForTrip: jest.fn(),
  getItinerariesWithStopsForTrip: jest.fn(),
  updateItinerary: jest.fn(),
  addStop: jest.fn(),
  removeStop: jest.fn(),
  reorderStops: jest.fn(),
  addDay: jest.fn(),
  removeDay: jest.fn(),
  updateDay: jest.fn(),
  reorderDays: jest.fn(),
  moveStopBetweenDays: jest.fn(),
  resetItineraryClient: jest.fn(),
}));

jest.mock('../../src/services/trip-places.service', () => ({
  bulkSavePlaces: jest.fn(),
  listTripPlaces: jest.fn(),
  deleteTripPlace: jest.fn(),
}));

jest.mock('../../src/services/apple.service', () => ({
  exchangeAuthorizationCode: jest.fn(),
  revokeRefreshToken: jest.fn(),
}));

const mockAuthMiddleware = authMiddleware as jest.MockedFunction<typeof authMiddleware>;

const VALID_UUID = '00000000-0000-0000-0000-000000000001';

describe('Auth middleware enforcement', () => {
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

  // All protected routes that must call authMiddleware
  const protectedRoutes: Array<{ method: 'GET' | 'POST' | 'PATCH' | 'DELETE'; url: string; payload?: Record<string, unknown> }> = [
    { method: 'POST', url: '/process-reel', payload: { url: 'https://www.tiktok.com/@user/video/123', tripId: VALID_UUID, userId: VALID_UUID } },
    { method: 'GET', url: `/job/${VALID_UUID}` },
    { method: 'POST', url: `/reels/${VALID_UUID}/locations`, payload: { name: 'Test', userId: VALID_UUID, tripId: VALID_UUID } },
    { method: 'POST', url: '/itineraries', payload: { reelId: VALID_UUID, tripId: VALID_UUID, userId: VALID_UUID } },
    { method: 'POST', url: '/itineraries/confirm', payload: { tripId: VALID_UUID, reelId: VALID_UUID, userId: VALID_UUID, itineraryName: 'Test', days: [{ dayNumber: 1, stops: [{ locationId: VALID_UUID, orderIndex: 0 }] }] } },
    { method: 'GET', url: `/itineraries/${VALID_UUID}?userId=${VALID_UUID}` },
    { method: 'GET', url: `/itineraries?tripId=${VALID_UUID}&userId=${VALID_UUID}` },
    { method: 'PATCH', url: `/itineraries/${VALID_UUID}`, payload: { userId: VALID_UUID, name: 'Test' } },
    { method: 'POST', url: `/itineraries/${VALID_UUID}/stops`, payload: { userId: VALID_UUID, dayId: VALID_UUID, placeId: 'test', name: 'Test', lat: 0, lng: 0, category: 'test' } },
    { method: 'DELETE', url: `/itineraries/${VALID_UUID}/stops/${VALID_UUID}?userId=${VALID_UUID}` },
    { method: 'PATCH', url: `/itineraries/${VALID_UUID}/stops/reorder`, payload: { userId: VALID_UUID, dayId: VALID_UUID, stopIds: [VALID_UUID] } },
    { method: 'POST', url: `/itineraries/${VALID_UUID}/days`, payload: { userId: VALID_UUID } },
    { method: 'DELETE', url: `/itineraries/${VALID_UUID}/days/${VALID_UUID}?userId=${VALID_UUID}` },
    { method: 'PATCH', url: `/itineraries/${VALID_UUID}/days/${VALID_UUID}`, payload: { userId: VALID_UUID, name: 'Test' } },
    { method: 'PATCH', url: `/itineraries/${VALID_UUID}/days/reorder`, payload: { userId: VALID_UUID, dayIds: [VALID_UUID] } },
    { method: 'PATCH', url: `/itineraries/${VALID_UUID}/stops/${VALID_UUID}/move`, payload: { userId: VALID_UUID, targetDayId: VALID_UUID, targetOrderIndex: 0 } },
    { method: 'POST', url: `/trips/${VALID_UUID}/places`, payload: { userId: VALID_UUID, places: [{ locationId: VALID_UUID, category: 'gastronomy' }] } },
    { method: 'GET', url: `/trips/${VALID_UUID}/places?userId=${VALID_UUID}` },
    { method: 'DELETE', url: `/trips/${VALID_UUID}/places/${VALID_UUID}?userId=${VALID_UUID}` },
    { method: 'POST', url: '/chat', payload: { message: 'hello' } },
    { method: 'POST', url: '/auth/apple-token', payload: { authorizationCode: 'test' } },
    { method: 'DELETE', url: '/account' },
  ];

  it.each(protectedRoutes)(
    '$method $url should invoke authMiddleware',
    async ({ method, url, payload }) => {
      await app.inject({
        method,
        url,
        payload,
      });

      expect(mockAuthMiddleware).toHaveBeenCalled();
    }
  );

  it('should NOT invoke authMiddleware on GET /health', async () => {
    mockAuthMiddleware.mockClear();

    await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(mockAuthMiddleware).not.toHaveBeenCalled();
  });

  it('should return 401 when authMiddleware rejects', async () => {
    // Override mock to simulate auth rejection
    mockAuthMiddleware.mockImplementationOnce(async (_request, reply) => {
      return reply.status(401).send({ error: 'Missing or invalid Authorization header' });
    });

    const res = await app.inject({
      method: 'POST',
      url: '/process-reel',
      payload: {
        url: 'https://www.tiktok.com/@user/video/123',
        tripId: VALID_UUID,
        userId: VALID_UUID,
      },
    });

    expect(res.statusCode).toBe(401);
    expect(res.json().error).toBe('Missing or invalid Authorization header');
  });
});
