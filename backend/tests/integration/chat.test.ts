import '../setup';
import { buildApp } from '../../src/app';
import { FastifyInstance } from 'fastify';

// Mock auth middleware
jest.mock('../../src/middleware/auth', () => ({
  authMiddleware: jest.fn(async (request: any) => {
    request.userId = 'test-user-123';
  }),
}));

// Mock supabase service — chat route calls checkAIConsent before proxying
jest.mock('../../src/services/supabase.service', () => ({
  checkAIConsent: jest.fn().mockResolvedValue(true),
}));

// Mock global fetch to simulate the Python Scout service
const mockFetch = jest.fn();
global.fetch = mockFetch as any;

describe('POST /chat (proxy to Python Scout)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should proxy request to Python service and return response', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({
        response: 'Here are your trips!',
        sessionId: 'abc-123',
      }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/chat',
      payload: { message: 'What trips do I have?' },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.response).toBe('Here are your trips!');
    expect(body.sessionId).toBe('abc-123');

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toContain('/chat');
    expect(options.method).toBe('POST');
    expect(options.headers['X-User-Id']).toBe('test-user-123');
  });

  it('should forward error status from Python service', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 429,
      json: async () => ({
        detail: "You're sending messages too quickly.",
      }),
    });

    const response = await app.inject({
      method: 'POST',
      url: '/chat',
      payload: { message: 'Another message' },
    });

    expect(response.statusCode).toBe(429);
  });

  it('should return 502 when Python service is unreachable', async () => {
    mockFetch.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const response = await app.inject({
      method: 'POST',
      url: '/chat',
      payload: { message: 'Hello' },
    });

    expect(response.statusCode).toBe(502);
    const body = JSON.parse(response.body);
    expect(body.error).toContain('temporarily unavailable');
  });

  it('should forward confirmAction payload to Python service', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({
        response: 'Stop added!',
        sessionId: 'abc-123',
      }),
    });

    const payload = {
      message: 'confirmed',
      sessionId: 'abc-123',
      confirmAction: {
        confirmed: true,
        action: {
          type: 'add_stop',
          description: 'Add Trattoria Mario',
          params: {
            itineraryId: '550e8400-e29b-41d4-a716-446655440000',
            placeName: 'Trattoria Mario',
            placeId: 'xyz',
          },
        },
      },
    };

    const response = await app.inject({
      method: 'POST',
      url: '/chat',
      payload,
    });

    expect(response.statusCode).toBe(200);

    const sentBody = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(sentBody.confirmAction.confirmed).toBe(true);
    expect(sentBody.confirmAction.action.type).toBe('add_stop');
  });

  it('should forward tripContext to Python service', async () => {
    mockFetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({
        response: 'Your itinerary has 5 stops.',
        sessionId: 'abc-123',
      }),
    });

    const payload = {
      message: 'Show me my itinerary',
      tripContext: {
        tripId: '550e8400-e29b-41d4-a716-446655440000',
        tripName: 'Italy Trip',
        itineraryId: '660e8400-e29b-41d4-a716-446655440000',
        itineraryName: 'Rome Day 1',
      },
    };

    const response = await app.inject({
      method: 'POST',
      url: '/chat',
      payload,
    });

    expect(response.statusCode).toBe(200);

    const sentBody = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(sentBody.tripContext.tripId).toBe('550e8400-e29b-41d4-a716-446655440000');
    expect(sentBody.tripContext.itineraryId).toBe('660e8400-e29b-41d4-a716-446655440000');
  });
});
