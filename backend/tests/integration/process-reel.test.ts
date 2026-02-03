import '../setup';
import { buildApp } from '../../src/app';
import { FastifyInstance } from 'fastify';
import { jobService } from '../../src/services/job.service';

// Mock all external services
jest.mock('../../src/services/supabase.service', () => ({
  checkRejectedUrl: jest.fn().mockResolvedValue({ rejected: false }),
  checkMonthlyLimit: jest.fn().mockResolvedValue({
    allowed: true,
    used: 3,
    limit: 10,
  }),
  validateTripOwnership: jest.fn().mockResolvedValue(true),
  createReel: jest.fn().mockResolvedValue({
    id: 'reel-123',
    trip_id: 'trip-123',
    url: 'https://www.tiktok.com/@user/video/123',
    processing_status: 'pending',
  }),
  updateReelStatus: jest.fn().mockResolvedValue(undefined),
  incrementReelCount: jest.fn().mockResolvedValue(undefined),
  cacheRejectedUrl: jest.fn().mockResolvedValue(undefined),
  resetSupabaseClient: jest.fn(),
}));

jest.mock('../../src/services/ytdlp.service', () => ({
  downloadAudio: jest.fn().mockResolvedValue({
    audioPath: '/tmp/test-audio.mp3',
    cleanup: jest.fn().mockResolvedValue(undefined),
  }),
  checkYtdlpInstalled: jest.fn().mockResolvedValue(true),
}));

jest.mock('../../src/services/whisper.service', () => ({
  transcribeAudio: jest.fn().mockResolvedValue(
    'Check out this amazing restaurant in Tokyo called Ichiran Ramen'
  ),
  resetWhisperClient: jest.fn(),
}));

const supabaseService = jest.requireMock(
  '../../src/services/supabase.service'
) as {
  checkRejectedUrl: jest.Mock;
  checkMonthlyLimit: jest.Mock;
  validateTripOwnership: jest.Mock;
  createReel: jest.Mock;
  updateReelStatus: jest.Mock;
  incrementReelCount: jest.Mock;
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
          userId: VALID_USER_ID,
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
          userId: VALID_USER_ID,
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
          userId: VALID_USER_ID,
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
          userId: VALID_USER_ID,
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
          userId: VALID_USER_ID,
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it('should reject invalid userId', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: {
          url: VALID_TIKTOK_URL,
          tripId: VALID_TRIP_ID,
          userId: 'not-a-uuid',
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
          userId: VALID_USER_ID,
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
          userId: VALID_USER_ID,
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
          userId: VALID_USER_ID,
        },
      });

      expect(res.statusCode).toBe(429);
      expect(res.json().used).toBe(10);
    });

    it('should reject request with missing fields', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/process-reel',
        payload: { url: VALID_TIKTOK_URL },
      });

      expect(res.statusCode).toBe(400);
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
          userId: VALID_USER_ID,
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
  });
});
