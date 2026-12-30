import { buildApp } from '../../src/app';
import { FastifyInstance } from 'fastify';

// Set test env before anything else
process.env.NODE_ENV = 'production'; // Enable rate limiting for these tests
process.env.PORT = '3000';
process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
process.env.OPENAI_API_KEY = 'sk-test-key';
process.env.GOOGLE_PLACES_API_KEY = 'test-google-places-key';
process.env.INTERNAL_API_SECRET = 'test-internal-secret';

const TEST_USER_ID = '660e8400-e29b-41d4-a716-446655440000';

// Mock auth middleware to pass through with a test userId (x-test-user overrides it)
jest.mock('../../src/middleware/auth', () => ({
  authMiddleware: jest.fn(async (request: { userId?: string; headers: Record<string, string | undefined> }) => {
    request.userId = request.headers['x-test-user'] ?? TEST_USER_ID;
  }),
  resetAuthClient: jest.fn(),
}));

// Mock all external services
jest.mock('../../src/services/supabase.service', () => ({
  checkRejectedUrl: jest.fn().mockResolvedValue({ rejected: false }),
  checkAIConsent: jest.fn().mockResolvedValue(true),
  checkMonthlyLimit: jest.fn().mockResolvedValue({ allowed: true, used: 0, limit: 10 }),
  validateTripOwnership: jest.fn().mockResolvedValue(true),
  checkReelExistsInTrip: jest.fn().mockResolvedValue(false),
  createReel: jest.fn().mockResolvedValue({ id: 'reel-1', url: 'test', processing_status: 'pending' }),
  linkReelToTrip: jest.fn(),
  updateReelStatus: jest.fn(),
  updateReelType: jest.fn(),
  updateRecommendedStart: jest.fn(),
  incrementReelCount: jest.fn(),
  cacheRejectedUrl: jest.fn(),
  findCachedLocationByName: jest.fn().mockResolvedValue(null),
  upsertLocation: jest.fn().mockResolvedValue('loc-1'),
  saveReelLocation: jest.fn(),
  findCompletedReelByUrl: jest.fn().mockResolvedValue(null),
  getLocationsFromReel: jest.fn().mockResolvedValue([]),
  getReelWithTrip: jest.fn().mockResolvedValue({ id: 'reel-1' }),
  validateReelAccess: jest.fn().mockResolvedValue(true),
  getTripDestination: jest.fn().mockResolvedValue(null),
  resetSupabaseClient: jest.fn(),
}));

jest.mock('../../src/services/ytdlp.service', () => ({
  downloadAudio: jest.fn().mockResolvedValue({
    audioPath: '/tmp/test.mp3',
    subtitleTier: 'none',
    subtitleText: null,
    description: '',
    title: '',
    contentType: 'video',
    cleanup: jest.fn(),
  }),
  downloadVideo: jest.fn(),
  checkYtdlpInstalled: jest.fn(),
}));

jest.mock('../../src/services/whisper.service', () => ({
  transcribeAudio: jest.fn().mockResolvedValue('test transcript'),
  resetWhisperClient: jest.fn(),
}));

jest.mock('../../src/services/classification.service', () => ({
  classifyReel: jest.fn().mockResolvedValue({
    isTravelRelated: true,
    reelType: 'single-day',
    dayCount: 1,
    destinationCountry: null,
  }),
}));

jest.mock('../../src/services/location-extraction.service', () => ({
  extractLocations: jest.fn().mockResolvedValue({ locations: [] }),
}));

jest.mock('../../src/services/places.service', () => ({
  geocodeLocation: jest.fn().mockResolvedValue(null),
}));

jest.mock('../../src/services/vision.service', () => ({
  extractFrames: jest.fn(),
  extractOverlayText: jest.fn(),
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

const VALID_UUID = '00000000-0000-0000-0000-000000000001';

describe('Rate limiting', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    // Restore NODE_ENV for other test suites
    process.env.NODE_ENV = 'test';
  });

  describe('global rate limit (60 req/min)', () => {
    it('should allow requests under the limit', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/health',
      });

      expect(res.statusCode).toBe(200);
    });

    it('should include rate limit headers in responses', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/health',
      });

      expect(res.headers['x-ratelimit-limit']).toBeDefined();
      expect(res.headers['x-ratelimit-remaining']).toBeDefined();
    });
  });

  describe('process-reel route-specific limit (5 req/min)', () => {
    it('should return 429 after exceeding 5 requests', async () => {
      // Send 5 requests (should all succeed with 202)
      for (let i = 0; i < 5; i++) {
        const res = await app.inject({
          method: 'POST',
          url: '/process-reel',
          payload: {
            url: `https://www.tiktok.com/@user/video/${1000 + i}`,
            tripId: VALID_UUID,
          },
        });
        expect(res.statusCode).toBe(202);
      }

      // 6th request should be rate limited
      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: 'https://www.tiktok.com/@user/video/9999',
          tripId: VALID_UUID,
        },
      });

      expect(res.statusCode).toBe(429);
      const body = res.json();
      expect(body.statusCode).toBe(429);
      expect(body.message).toContain('Rate limit exceeded');
    });
  });

  describe('locations route-specific limit (20 req/min)', () => {
    it('should allow requests under the 20 req/min limit', async () => {
      const res = await app.inject({
        method: 'POST',
        url: `/reels/${VALID_UUID}/locations`,
        payload: {
          name: 'Test Place',
          tripId: VALID_UUID,
        },
      });

      // Should not be 429 (could be 422 if geocode fails, that's fine)
      expect(res.statusCode).not.toBe(429);
    });
  });

  describe('error response format', () => {
    it('should return consistent 429 error structure', async () => {
      // Exhaust process-reel limit (already at 5 from previous test)
      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: 'https://www.tiktok.com/@user/video/overflow',
          tripId: VALID_UUID,
        },
      });

      expect(res.statusCode).toBe(429);
      const body = res.json();
      expect(body).toEqual({
        statusCode: 429,
        error: 'Too Many Requests',
        message: 'Rate limit exceeded. Please try again later.',
      });
    });

    it('should include retry-after header on 429', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: 'https://www.tiktok.com/@user/video/overflow2',
          tripId: VALID_UUID,
        },
      });

      expect(res.statusCode).toBe(429);
      expect(res.headers['retry-after']).toBeDefined();
    });
  });

  // Behind Railway's proxy every request shares the same socket IP
  describe('limits are not shared between clients', () => {
    const submitReel = (user: string) =>
      app.inject({
        method: 'POST',
        url: '/process-reel',
        headers: { 'x-test-user': user },
        payload: {
          url: 'https://www.tiktok.com/@user/video/1234',
          tripId: VALID_UUID,
        },
      });

    const health = (ip: string) =>
      app.inject({ method: 'GET', url: '/health', headers: { 'x-real-ip': ip } });

    it('should count each authenticated user separately', async () => {
      for (let i = 0; i < 5; i++) {
        expect((await submitReel('user-a')).statusCode).toBe(202);
      }
      expect((await submitReel('user-a')).statusCode).toBe(429);

      expect((await submitReel('user-b')).statusCode).toBe(202);
    });

    it('should count each client IP separately on routes without auth', async () => {
      for (let i = 0; i < 60; i++) {
        expect((await health('203.0.113.1')).statusCode).toBe(200);
      }
      expect((await health('203.0.113.1')).statusCode).toBe(429);

      expect((await health('203.0.113.2')).statusCode).toBe(200);
    });
  });
});
