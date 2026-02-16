/**
 * Test: Content-Type header on DELETE requests
 * Verifies that DELETE requests without body don't send Content-Type header
 * (fixes Fastify 400 "Unexpected end of JSON input" error)
 */

import { api } from '../services/api';
import { supabase } from '../services/supabase';

// Mock fetch globally
global.fetch = jest.fn();

// Mock supabase
jest.mock('../services/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
    },
  },
}));

describe('API DELETE requests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true }),
    });
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: {
        session: {
          access_token: 'test-token',
        },
      },
    });
  });

  it('should NOT include Content-Type header on DELETE requests without body', async () => {
    await api.removeStop('itinerary-id', 'stop-id', 'user-id');

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/itineraries/itinerary-id/stops/stop-id'),
      expect.objectContaining({
        method: 'DELETE',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-token',
        }),
        body: undefined,
      })
    );

    const call = (global.fetch as jest.Mock).mock.calls[0];
    const headers = call[1].headers;
    expect(headers['Content-Type']).toBeUndefined();
  });

  it('should NOT include Content-Type header on removeDay', async () => {
    await api.removeDay('itinerary-id', 'day-id', 'user-id');

    const call = (global.fetch as jest.Mock).mock.calls[0];
    const headers = call[1].headers;
    expect(headers['Content-Type']).toBeUndefined();
  });

  it('should NOT include Content-Type header on deleteTripPlace', async () => {
    await api.deleteTripPlace('trip-id', 'place-id', 'user-id');

    const call = (global.fetch as jest.Mock).mock.calls[0];
    const headers = call[1].headers;
    expect(headers['Content-Type']).toBeUndefined();
  });

  it('should INCLUDE Content-Type header on POST requests with body', async () => {
    await api.processReel({ url: 'https://tiktok.com/test', tripId: 'trip-id', userId: 'user-id' });

    const call = (global.fetch as jest.Mock).mock.calls[0];
    const headers = call[1].headers;
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('should INCLUDE Content-Type header on PATCH requests with body', async () => {
    await api.updateItinerary('itinerary-id', 'user-id', { name: 'New Name' });

    const call = (global.fetch as jest.Mock).mock.calls[0];
    const headers = call[1].headers;
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('should NOT include Content-Type header on GET requests', async () => {
    await api.getJobStatus('job-id');

    const call = (global.fetch as jest.Mock).mock.calls[0];
    const headers = call[1].headers;
    expect(headers['Content-Type']).toBeUndefined();
  });
});
