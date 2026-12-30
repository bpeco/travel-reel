import '../setup';
import { buildApp } from '../../src/app';
import { FastifyInstance } from 'fastify';
import { jobService } from '../../src/services/job.service';

// Mock all external services
jest.mock('../../src/services/supabase.service', () => ({
  checkRejectedUrl: jest.fn().mockResolvedValue({ rejected: false }),
  checkAIConsent: jest.fn().mockResolvedValue(true),
  checkMonthlyLimit: jest.fn().mockResolvedValue({
    allowed: true,
    used: 3,
    limit: 10,
  }),
  validateTripOwnership: jest.fn().mockResolvedValue(true),
  checkTripReelExists: jest.fn().mockResolvedValue(false),
  findOrCreateReel: jest.fn().mockResolvedValue({
    id: 'reel-123',
    url: 'https://www.tiktok.com/@user/video/123',
    processing_status: 'pending',
  }),
  createReel: jest.fn().mockResolvedValue({
    id: 'reel-123',
    url: 'https://www.tiktok.com/@user/video/123',
    processing_status: 'pending',
  }),
  linkReelToTrip: jest.fn().mockResolvedValue(undefined),
  updateReelStatus: jest.fn().mockResolvedValue(undefined),
  updateReelType: jest.fn().mockResolvedValue(undefined),
  updateRecommendedStart: jest.fn().mockResolvedValue(undefined),
  incrementReelCount: jest.fn().mockResolvedValue(undefined),
  cacheRejectedUrl: jest.fn().mockResolvedValue(undefined),
  findCachedLocationByName: jest.fn().mockResolvedValue(null),
  upsertLocation: jest.fn().mockResolvedValue('loc-123'),
  saveLocationExtraction: jest.fn().mockResolvedValue(undefined),
  saveReelLocation: jest.fn().mockResolvedValue(undefined),
  findCompletedReelByUrl: jest.fn().mockResolvedValue(null),
  copyLocationExtractions: jest.fn().mockResolvedValue(undefined),
  getLocationsFromExtractions: jest.fn().mockResolvedValue([]),
  getLocationsFromReel: jest.fn().mockResolvedValue([]),
  getTripDestination: jest.fn().mockResolvedValue('Japan'),
  resetSupabaseClient: jest.fn(),
}));

jest.mock('../../src/services/ytdlp.service', () => ({
  downloadAudio: jest.fn().mockResolvedValue({
    audioPath: '/tmp/test-audio.mp3',
    subtitleTier: 'none',
    subtitleText: null,
    description: '',
    title: '',
    contentType: 'video',
    cleanup: jest.fn().mockResolvedValue(undefined),
  }),
  downloadVideo: jest.fn().mockResolvedValue({
    videoPath: '/tmp/test-video.mp4',
    cleanup: jest.fn().mockResolvedValue(undefined),
  }),
  checkYtdlpInstalled: jest.fn().mockResolvedValue(true),
}));

jest.mock('../../src/services/vision.service', () => ({
  extractFrames: jest.fn().mockResolvedValue({
    framePaths: [],
    cleanup: jest.fn().mockResolvedValue(undefined),
  }),
  extractOverlayText: jest.fn().mockResolvedValue(''),
}));

jest.mock('../../src/services/whisper.service', () => ({
  transcribeAudio: jest.fn().mockResolvedValue(
    'Check out this amazing restaurant in Tokyo called Ichiran Ramen, you absolutely have to visit it when you are in Japan'
  ),
  resetWhisperClient: jest.fn(),
}));

jest.mock('../../src/services/classification.service', () => ({
  classifyReel: jest.fn().mockResolvedValue({
    reelType: 'single-day',
    isTravelRelated: true,
  }),
}));

jest.mock('../../src/services/location-extraction.service', () => ({
  extractLocations: jest.fn().mockResolvedValue({
    isTravelRelated: true,
    locations: [
      {
        name: 'Ichiran Ramen',
        category: 'restaurant',
        context: 'amazing restaurant',
      },
    ],
  }),
}));

jest.mock('../../src/services/places.service', () => ({
  geocodeLocation: jest.fn().mockResolvedValue({
    name: 'Ichiran Ramen',
    lat: 35.6595,
    lng: 139.7004,
    placeId: 'ChIJ_test123',
    category: 'restaurant',
    city: 'Tokyo',
    country: 'Japan',
  }),
}));

const supabaseService = jest.requireMock(
  '../../src/services/supabase.service'
) as {
  checkRejectedUrl: jest.Mock;
  checkMonthlyLimit: jest.Mock;
  validateTripOwnership: jest.Mock;
  checkTripReelExists: jest.Mock;
  findOrCreateReel: jest.Mock;
  createReel: jest.Mock;
  linkReelToTrip: jest.Mock;
  updateReelStatus: jest.Mock;
  incrementReelCount: jest.Mock;
  cacheRejectedUrl: jest.Mock;
  findCachedLocationByName: jest.Mock;
  upsertLocation: jest.Mock;
  saveLocationExtraction: jest.Mock;
  findCompletedReelByUrl: jest.Mock;
  copyLocationExtractions: jest.Mock;
  getLocationsFromExtractions: jest.Mock;
  getLocationsFromReel: jest.Mock;
};

const ytdlpService = jest.requireMock(
  '../../src/services/ytdlp.service'
) as {
  downloadAudio: jest.Mock;
  downloadVideo: jest.Mock;
  checkYtdlpInstalled: jest.Mock;
};

const whisperService = jest.requireMock(
  '../../src/services/whisper.service'
) as {
  transcribeAudio: jest.Mock;
  resetWhisperClient: jest.Mock;
};

const visionService = jest.requireMock(
  '../../src/services/vision.service'
) as {
  extractOverlayText: jest.Mock;
};

const VALID_TIKTOK_URL = 'https://www.tiktok.com/@user/video/1234567890';
const VALID_INSTAGRAM_URL = 'https://www.instagram.com/reel/ABC123/';
const VALID_TRIP_ID = '550e8400-e29b-41d4-a716-446655440000';
const VALID_USER_ID = '660e8400-e29b-41d4-a716-446655440000';

describe('API Routes', () => {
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

  describe('GET /health', () => {
    it('should return ok status', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/health',
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ status: 'ok' });
    });
  });

  describe('POST /process-reel', () => {
    it('should accept a valid TikTok URL and return jobId', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(202);
      const body = res.json();
      expect(body.jobId).toBeDefined();
      expect(typeof body.jobId).toBe('string');
    });

    it('should accept a valid Instagram URL', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_INSTAGRAM_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(202);
      expect(res.json().jobId).toBeDefined();
    });

    it('should reject invalid URL format', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: 'not-a-url',
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(400);
      expect(res.json().error).toBe('Validation failed');
    });

    it('should reject non-TikTok/Instagram URLs', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: 'https://www.youtube.com/watch?v=123',
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(400);
      expect(res.json().error).toBe('Validation failed');
    });

    it('should reject invalid tripId', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: 'not-a-uuid',
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should reject previously rejected URLs', async () => {
      supabaseService.checkRejectedUrl.mockResolvedValueOnce({
        rejected: true,
        reason: 'Not a travel reel',
      });

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(422);
      expect(res.json().reason).toBe('Not a travel reel');
    });

    it('should reject if user does not own the trip', async () => {
      supabaseService.validateTripOwnership.mockResolvedValueOnce(false);

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(403);
    });

    it('should reject when monthly limit is reached', async () => {
      supabaseService.checkMonthlyLimit.mockResolvedValueOnce({
        allowed: false,
        used: 10,
        limit: 10,
      });

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(429);
      expect(res.json().used).toBe(10);
    });

    it('should bypass monthly limit check when DISABLE_REEL_LIMIT is enabled', async () => {
      // Mock DISABLE_REEL_LIMIT enabled
      const { resetEnv } = await import('../../src/config/env');
      const originalEnv = process.env.DISABLE_REEL_LIMIT;
      process.env.DISABLE_REEL_LIMIT = 'true';
      resetEnv(); // Reset cached env to pick up new value

      // Mock user at limit
      supabaseService.checkMonthlyLimit.mockResolvedValueOnce({
        allowed: true, // bypass returns allowed: true
        used: 0,
        limit: Infinity,
      });

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      // Should succeed even though user would normally be at limit
      expect(res.statusCode).toBe(202);
      expect(res.json().jobId).toBeDefined();

      // Cleanup
      if (originalEnv === undefined) {
        delete process.env.DISABLE_REEL_LIMIT;
      } else {
        process.env.DISABLE_REEL_LIMIT = originalEnv;
      }
      resetEnv();
    });

    it('should allow reprocessing same URL in same trip', async () => {
      // Simulate reel already linked to this trip
      supabaseService.checkTripReelExists.mockResolvedValueOnce(true);

      // Mock findCompletedReelByUrl to return existing data (reuse path)
      supabaseService.findCompletedReelByUrl.mockResolvedValueOnce({
        reel: {
          id: 'existing-reel-456',
          url: VALID_TIKTOK_URL,
          transcript: 'Visit Tokyo Tower',
          is_travel_reel: true,
          processing_status: 'completed' as const,
          error_message: null,
          reel_type: 'single-day',
        },
        locationExtractions: [{ raw_text: 'Tokyo Tower', resolved_location_id: 'loc-1' }],
      });

      supabaseService.getLocationsFromReel.mockResolvedValueOnce([{
        rawText: 'Tokyo Tower',
        resolvedLocation: {
          name: 'Tokyo Tower', lat: 35.6586, lng: 139.7454,
          placeId: 'ChIJ_tower', category: 'landmark', city: 'Tokyo', country: 'Japan',
        },
      }]);

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(202);

      // Wait for async processing
      await new Promise((r) => setTimeout(r, 200));

      const { jobId } = res.json();
      const jobRes = await app.inject({ method: 'GET', url: `/job/${jobId}` });
      const body = jobRes.json();

      expect(body.status).toBe('completed');
      // Should NOT increment reel count since already linked
      expect(supabaseService.incrementReelCount).not.toHaveBeenCalled();
    });

    it('should reject request with missing fields', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: { url: VALID_TIKTOK_URL },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should skip Whisper when manual subtitles are available (tier 1)', async () => {
      // Mock downloadAudio to return tier 1 (manual subs, no audio)
      ytdlpService.downloadAudio.mockResolvedValueOnce({
        audioPath: null,
        subtitleTier: 'manual',
        subtitleText: 'Visit the Colosseum and Trevi Fountain in Rome',
        description: '',
        title: '',
        contentType: 'video',
        cleanup: jest.fn().mockResolvedValue(undefined),
      });

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(202);
      const { jobId } = res.json();

      // Wait for async processing
      await new Promise((r) => setTimeout(r, 300));

      const jobRes = await app.inject({ method: 'GET', url: `/job/${jobId}` });
      const body = jobRes.json();

      if (body.status === 'failed') {
        console.log('[TEST DEBUG] Job failed with error:', body.error);
      }

      expect(body.status).toBe('completed');
      // Whisper should NOT have been called
      expect(whisperService.transcribeAudio).not.toHaveBeenCalled();
      // Transcript should be the subtitle text
      expect(body.result.transcript).toBe('Visit the Colosseum and Trevi Fountain in Rome');
      expect(body.result.subtitleTier).toBe('manual');
    });

    it('should combine Whisper + auto-subs for tier 2', async () => {
      // Mock downloadAudio to return tier 2 (auto subs + audio)
      ytdlpService.downloadAudio.mockResolvedValueOnce({
        audioPath: '/tmp/test-audio.mp3',
        subtitleTier: 'auto',
        subtitleText: 'Auto generated: Colosseum Roma Trevi Fountain',
        description: '',
        title: '',
        contentType: 'video',
        cleanup: jest.fn().mockResolvedValue(undefined),
      });

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(202);
      const { jobId } = res.json();

      // Wait for async processing
      await new Promise((r) => setTimeout(r, 300));

      const jobRes = await app.inject({ method: 'GET', url: `/job/${jobId}` });
      const body = jobRes.json();

      expect(body.status).toBe('completed');
      // Whisper SHOULD have been called (tier 2 uses Whisper + subs as context)
      expect(whisperService.transcribeAudio).toHaveBeenCalledWith('/tmp/test-audio.mp3');
      expect(body.result.subtitleTier).toBe('auto');
    });

    it('should read the video frames when nobody speaks (tier 4)', async () => {
      whisperService.transcribeAudio.mockResolvedValueOnce('');
      const overlay = 'Day 1 Colosseum, Trevi Fountain, Pantheon and Piazza Navona in Rome Italy';
      visionService.extractOverlayText.mockResolvedValueOnce(overlay);

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: { url: VALID_TIKTOK_URL, tripId: VALID_TRIP_ID },
      });
      const { jobId } = res.json();
      await new Promise((r) => setTimeout(r, 300));

      const body = (await app.inject({ method: 'GET', url: `/job/${jobId}` })).json();
      expect(body.status).toBe('completed');
      expect(body.result.transcript).toContain(overlay);
    });

    it('should read the frames and description when the video has no audio track', async () => {
      const overlay = 'Colosseum, Trevi Fountain, Pantheon and Piazza Navona';
      const description = 'How to spend 1 perfect day in Rome';
      visionService.extractOverlayText.mockResolvedValueOnce(overlay);
      whisperService.transcribeAudio.mockClear();
      ytdlpService.downloadAudio.mockResolvedValueOnce({
        audioPath: null,
        subtitleTier: 'none',
        subtitleText: null,
        description,
        title: '',
        contentType: 'video',
        cleanup: jest.fn().mockResolvedValue(undefined),
      });

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: { url: VALID_TIKTOK_URL, tripId: VALID_TRIP_ID },
      });
      const { jobId } = res.json();
      await new Promise((r) => setTimeout(r, 300));

      const body = (await app.inject({ method: 'GET', url: `/job/${jobId}` })).json();
      expect(whisperService.transcribeAudio).not.toHaveBeenCalled();
      expect(body.status).toBe('completed');
      expect(body.result.transcript).toContain(overlay);
      expect(body.result.transcript).toContain(description);
    });

    it('should use the auto-subs as transcript when nobody speaks (tier 2)', async () => {
      whisperService.transcribeAudio.mockResolvedValueOnce('');
      ytdlpService.downloadAudio.mockResolvedValueOnce({
        audioPath: '/tmp/test-audio.mp3',
        subtitleTier: 'auto',
        subtitleText: 'Colosseum and Trevi Fountain in Rome',
        description: '',
        title: '',
        contentType: 'video',
        cleanup: jest.fn().mockResolvedValue(undefined),
      });

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: { url: VALID_TIKTOK_URL, tripId: VALID_TRIP_ID },
      });
      const { jobId } = res.json();
      await new Promise((r) => setTimeout(r, 300));

      const body = (await app.inject({ method: 'GET', url: `/job/${jobId}` })).json();
      expect(body.status).toBe('completed');
      expect(body.result.transcript).toBe('Colosseum and Trevi Fountain in Rome');
    });

    it('should reuse existing reel data when URL was already processed', async () => {
      // Mock findCompletedReelByUrl to return existing data
      const existingReelData = {
        reel: {
          id: 'existing-reel-456',
          trip_id: 'other-trip-789',
          url: VALID_TIKTOK_URL,
          transcript: 'This is Tokyo, visit Shibuya and Senso-ji Temple',
          is_travel_reel: true,
          processing_status: 'completed' as const,
          error_message: null,
          reel_type: 'single-day',
        },
        locationExtractions: [
          {
            raw_text: 'Shibuya',
            resolved_location_id: 'loc-shibuya',
          },
          {
            raw_text: 'Senso-ji Temple',
            resolved_location_id: 'loc-sensoji',
          },
        ],
      };

      supabaseService.findCompletedReelByUrl.mockResolvedValueOnce(existingReelData);

      // Mock getLocationsFromReel to return the locations (renamed from getLocationsFromExtractions)
      supabaseService.getLocationsFromReel.mockResolvedValueOnce([
        {
          rawText: 'Shibuya',
          resolvedLocation: {
            name: 'Shibuya',
            lat: 35.6617,
            lng: 139.7040,
            placeId: 'ChIJ_shibuya',
            category: 'district',
            city: 'Tokyo',
            country: 'Japan',
          },
        },
        {
          rawText: 'Senso-ji Temple',
          resolvedLocation: {
            name: 'Senso-ji Temple',
            lat: 35.7148,
            lng: 139.7967,
            placeId: 'ChIJ_sensoji',
            category: 'temple',
            city: 'Tokyo',
            country: 'Japan',
          },
        },
      ]);

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(202);
      const { jobId } = res.json();

      // Wait for async processing
      await new Promise((r) => setTimeout(r, 200));

      const jobRes = await app.inject({ method: 'GET', url: `/job/${jobId}` });
      const body = jobRes.json();

      // Job should be completed with reused data
      expect(body.status).toBe('completed');
      expect(body.result.transcript).toBe(existingReelData.reel.transcript);
      expect(body.result.locations).toHaveLength(2);

      // Verify we did NOT call expensive operations
      const extractionService = jest.requireMock('../../src/services/location-extraction.service');
      const placesService = jest.requireMock('../../src/services/places.service');
      expect(extractionService.extractLocations).not.toHaveBeenCalled();
      expect(placesService.geocodeLocation).not.toHaveBeenCalled();

      // Verify we DID link the reel and fetch locations (no copy needed)
      expect(supabaseService.linkReelToTrip).toHaveBeenCalled();
      expect(supabaseService.getLocationsFromReel).toHaveBeenCalled();
      expect(supabaseService.incrementReelCount).toHaveBeenCalledWith(VALID_USER_ID);
    });

  });

  describe('GET /job/:id', () => {
    it('should return 404 for unknown job', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/job/550e8400-e29b-41d4-a716-446655440000',
      });

      expect(res.statusCode).toBe(404);
    });

    it('should return 400 for invalid job ID', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/job/not-a-uuid',
      });

      expect(res.statusCode).toBe(400);
    });

    it('should return processing status for active job', async () => {
      // Create a job by posting a valid request
      const postRes = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      const { jobId } = postRes.json();

      const res = await app.inject({
        method: 'GET',
        url: `/job/${jobId}`,
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.status).toBeDefined();
      expect(['processing', 'completed', 'failed']).toContain(body.status);
    });

    it('should reject non-travel reel via OpenAI analysis', async () => {
      // Mock classifyReel to return isTravelRelated: false
      const classificationService = jest.requireMock('../../src/services/classification.service');
      classificationService.classifyReel.mockResolvedValueOnce({
        reelType: 'single-day',
        isTravelRelated: false,
      });

      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
        },
      });

      expect(res.statusCode).toBe(202);
      const { jobId } = res.json();

      // Wait a bit for async processing
      await new Promise((r) => setTimeout(r, 200));

      const jobRes = await app.inject({ method: 'GET', url: `/job/${jobId}` });
      const body = jobRes.json();

      // Job should be failed due to non-travel content
      expect(body.status).toBe('failed');
      expect(body.error).toContain('No identifiable places found');
    });

  });
});
