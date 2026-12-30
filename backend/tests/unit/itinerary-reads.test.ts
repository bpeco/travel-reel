import {
  getItinerary,
  getItinerariesForTrip,
  resetItineraryClient,
} from '../../src/services/itinerary.service';

type Result = { data: unknown; error: { message: string } | null };

/** Fake client: records when each table is queried and resolves on the next tick. */
const mockEvents: string[] = [];
let mockResults: Record<string, Result> = {};

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    from: (table: string) => {
      mockEvents.push(`start ${table}`);
      const query: Record<string, unknown> = {
        then: (resolve: (r: Result) => unknown) =>
          new Promise<void>((done) => setTimeout(done, 1)).then(() => {
            mockEvents.push(`end ${table}`);
            return resolve(mockResults[table]);
          }),
      };
      for (const method of ['select', 'eq', 'is', 'in', 'order', 'single']) {
        query[method] = () => query;
      }
      return query;
    },
  })),
}));

jest.mock('../../src/config/env', () => ({
  getEnv: jest.fn(() => ({ SUPABASE_URL: 'https://test.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'key' })),
}));

const startsBeforeFirstEnd = () => {
  const firstEnd = mockEvents.findIndex((event) => event.startsWith('end'));
  return mockEvents.slice(0, firstEnd).map((event) => event.replace('start ', ''));
};

const location = (id: string) => ({
  id, name: id, lat: 1, lng: 2, google_place_id: `g-${id}`, category: 'culture', city: null, country: null,
});

beforeEach(() => {
  mockEvents.length = 0;
  resetItineraryClient();
});

describe('getItinerariesForTrip', () => {
  beforeEach(() => {
    mockResults = {
      trips: { data: { id: 'trip-1' }, error: null },
      itineraries: {
        data: [
          {
            id: 'it-1', name: 'Rome', status: 'confirmed', created_at: '2026-01-01', reel_id: null, num_days: 2,
            stops: [
              { locations: { category: 'gastronomy' } },
              { locations: { category: 'culture' } },
              { locations: { category: 'gastronomy' } },
              { locations: null },
            ],
          },
          { id: 'it-2', name: 'Empty', status: 'draft', created_at: '2026-01-02', reel_id: null, num_days: null, stops: [] },
        ],
        error: null,
      },
    };
  });

  it('counts stops and lists each category once', async () => {
    const result = await getItinerariesForTrip('trip-1', 'user-1');

    expect(result).toEqual([
      expect.objectContaining({ id: 'it-1', dayCount: 2, stopCount: 4, categories: ['gastronomy', 'culture'] }),
      expect.objectContaining({ id: 'it-2', dayCount: 0, stopCount: 0, categories: [] }),
    ]);
  });

  it('asks the database for everything at once', async () => {
    await getItinerariesForTrip('trip-1', 'user-1');
    expect(startsBeforeFirstEnd().sort()).toEqual(['itineraries', 'trips']);
    expect(mockEvents).toHaveLength(4);
  });

  it('returns nothing from a trip that belongs to someone else', async () => {
    mockResults.trips = { data: null, error: { message: 'no rows' } };
    await expect(getItinerariesForTrip('trip-1', 'intruder')).rejects.toThrow('Trip not found or access denied');
  });

  it('reports a database failure', async () => {
    mockResults.itineraries = { data: null, error: { message: 'boom' } };
    await expect(getItinerariesForTrip('trip-1', 'user-1')).rejects.toThrow('Failed to fetch itineraries: boom');
  });
});

describe('getItinerary', () => {
  beforeEach(() => {
    mockResults = {
      itineraries: {
        data: { id: 'it-1', name: 'Rome', status: 'confirmed', reel_id: null, trip_id: 'trip-1', created_at: '2026-01-01', trips: { user_id: 'user-1' } },
        error: null,
      },
      itinerary_days: { data: [{ id: 'day-1', day_number: 1, name: null, planned_date: null }], error: null },
      stops: {
        data: [
          { id: 's-1', order_index: 0, user_notes: null, day_id: 'day-1', locations: location('a') },
          { id: 's-2', order_index: 0, user_notes: null, day_id: 'deleted-day', locations: location('b') },
        ],
        error: null,
      },
    };
  });

  it('puts stops in their day and leaves out those of deleted days', async () => {
    const result = await getItinerary('it-1', 'user-1');
    expect(result.days).toHaveLength(1);
    expect(result.days[0].stops.map((stop) => stop.id)).toEqual(['s-1']);
  });

  it('asks the database for everything at once', async () => {
    await getItinerary('it-1', 'user-1');
    expect(startsBeforeFirstEnd().sort()).toEqual(['itineraries', 'itinerary_days', 'stops']);
  });

  it('returns nothing from an itinerary that belongs to someone else', async () => {
    await expect(getItinerary('it-1', 'intruder')).rejects.toThrow('Access denied');
  });

  it.each(['itinerary_days', 'stops'])('reports a failure reading %s', async (table) => {
    mockResults[table] = { data: null, error: { message: 'boom' } };
    await expect(getItinerary('it-1', 'user-1')).rejects.toThrow('boom');
  });
});
