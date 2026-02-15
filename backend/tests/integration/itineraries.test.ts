import '../setup';
import { buildApp } from '../../src/app';
import { FastifyInstance } from 'fastify';

// Mock the itinerary service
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

// Mock other services that are registered in app.ts
jest.mock('../../src/services/supabase.service', () => ({
  checkRejectedUrl: jest.fn(),
  checkMonthlyLimit: jest.fn(),
  validateTripOwnership: jest.fn(),
  checkReelExistsInTrip: jest.fn(),
  createReel: jest.fn(),
  updateReelStatus: jest.fn(),
  incrementReelCount: jest.fn(),
  cacheRejectedUrl: jest.fn(),
  findCachedLocationByName: jest.fn(),
  upsertLocation: jest.fn(),
  saveLocationExtraction: jest.fn(),
  findCompletedReelByUrl: jest.fn(),
  copyLocationExtractions: jest.fn(),
  getLocationsFromExtractions: jest.fn(),
  resetSupabaseClient: jest.fn(),
}));

jest.mock('../../src/services/ytdlp.service', () => ({
  downloadAudio: jest.fn(),
  checkYtdlpInstalled: jest.fn(),
}));

jest.mock('../../src/services/whisper.service', () => ({
  transcribeAudio: jest.fn(),
  resetWhisperClient: jest.fn(),
}));

jest.mock('../../src/services/location-extraction.service', () => ({
  extractLocations: jest.fn(),
}));

jest.mock('../../src/services/places.service', () => ({
  geocodeLocation: jest.fn(),
}));

import {
  createItinerary,
  createConfirmedItinerary,
  getItinerary,
  getItinerariesForTrip,
  getItinerariesWithStopsForTrip,
  updateItinerary,
  addStop,
  removeStop,
  reorderStops,
  addDay,
  removeDay,
  updateDay,
  reorderDays,
  moveStopBetweenDays,
} from '../../src/services/itinerary.service';

const mockCreateItinerary = createItinerary as jest.MockedFunction<typeof createItinerary>;
const mockCreateConfirmedItinerary = createConfirmedItinerary as jest.MockedFunction<typeof createConfirmedItinerary>;
const mockGetItinerary = getItinerary as jest.MockedFunction<typeof getItinerary>;
const mockGetItinerariesForTrip = getItinerariesForTrip as jest.MockedFunction<typeof getItinerariesForTrip>;
const mockGetItinerariesWithStops = getItinerariesWithStopsForTrip as jest.MockedFunction<typeof getItinerariesWithStopsForTrip>;
const mockUpdateItinerary = updateItinerary as jest.MockedFunction<typeof updateItinerary>;
const mockAddStop = addStop as jest.MockedFunction<typeof addStop>;
const mockRemoveStop = removeStop as jest.MockedFunction<typeof removeStop>;
const mockReorderStops = reorderStops as jest.MockedFunction<typeof reorderStops>;
const mockAddDay = addDay as jest.MockedFunction<typeof addDay>;
const mockRemoveDay = removeDay as jest.MockedFunction<typeof removeDay>;
const mockUpdateDay = updateDay as jest.MockedFunction<typeof updateDay>;
const mockReorderDays = reorderDays as jest.MockedFunction<typeof reorderDays>;
const mockMoveStopBetweenDays = moveStopBetweenDays as jest.MockedFunction<typeof moveStopBetweenDays>;

const VALID_UUID = '00000000-0000-0000-0000-000000000001';
const VALID_UUID_2 = '00000000-0000-0000-0000-000000000002';
const VALID_UUID_3 = '00000000-0000-0000-0000-000000000003';
const VALID_UUID_4 = '00000000-0000-0000-0000-000000000004';

const mockItineraryResponse = {
  id: VALID_UUID,
  name: 'Test Trip Itinerary',
  status: 'draft',
  reelId: VALID_UUID_2,
  tripId: VALID_UUID_3,
  createdAt: '2026-01-01T00:00:00.000Z',
  days: [
    {
      id: VALID_UUID_4,
      dayNumber: 1,
      name: null,
      plannedDate: null,
      stops: [
        {
          id: 'stop-1',
          orderIndex: 0,
          distanceToNextKm: 2.5,
          userNotes: null,
          location: {
            id: 'loc-1',
            name: 'Eiffel Tower',
            lat: 48.8584,
            lng: 2.2945,
            placeId: 'ChIJ1',
            category: 'activities',
            city: 'Paris',
            country: 'France',
          },
        },
        {
          id: 'stop-2',
          orderIndex: 1,
          distanceToNextKm: null,
          userNotes: null,
          location: {
            id: 'loc-2',
            name: 'Louvre Museum',
            lat: 48.8606,
            lng: 2.3376,
            placeId: 'ChIJ2',
            category: 'activities',
            city: 'Paris',
            country: 'France',
          },
        },
      ],
    },
  ],
};

describe('POST /itineraries', () => {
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

  it('should create an itinerary successfully', async () => {
    mockCreateItinerary.mockResolvedValue(mockItineraryResponse);

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: {
        reelId: VALID_UUID_2,
        tripId: VALID_UUID_3,
        userId: VALID_UUID,
      },
    });

    expect(response.statusCode).toBe(201);
    const body = JSON.parse(response.body);
    expect(body.itinerary).toBeDefined();
    expect(body.itinerary.days).toHaveLength(1);
    expect(body.itinerary.days[0].stops).toHaveLength(2);
    expect(mockCreateItinerary).toHaveBeenCalledWith({
      reelId: VALID_UUID_2,
      tripId: VALID_UUID_3,
      userId: VALID_UUID,
    });
  });

  it('should return 400 for invalid body', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: { reelId: 'not-a-uuid' },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('Validation failed');
  });

  it('should return 400 for missing required fields', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: {},
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 404 when trip not found', async () => {
    mockCreateItinerary.mockRejectedValue(new Error('Trip not found or access denied'));

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: {
        reelId: VALID_UUID_2,
        tripId: VALID_UUID_3,
        userId: VALID_UUID,
      },
    });

    expect(response.statusCode).toBe(404);
  });

  it('should return 422 when no confirmed locations', async () => {
    mockCreateItinerary.mockRejectedValue(
      new Error('No confirmed locations with geocoding data found')
    );

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: {
        reelId: VALID_UUID_2,
        tripId: VALID_UUID_3,
        userId: VALID_UUID,
      },
    });

    expect(response.statusCode).toBe(422);
  });

  it('should return 500 for unexpected errors', async () => {
    mockCreateItinerary.mockRejectedValue(new Error('Database connection failed'));

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: {
        reelId: VALID_UUID_2,
        tripId: VALID_UUID_3,
        userId: VALID_UUID,
      },
    });

    expect(response.statusCode).toBe(500);
  });
});

describe('GET /itineraries/:id', () => {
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

  it('should fetch an itinerary successfully', async () => {
    mockGetItinerary.mockResolvedValue(mockItineraryResponse);

    const response = await app.inject({
      method: 'GET',
      url: `/itineraries/${VALID_UUID}?userId=${VALID_UUID}`,
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.itinerary).toBeDefined();
    expect(body.itinerary.days).toHaveLength(1);
    expect(body.itinerary.days[0].stops).toHaveLength(2);
  });

  it('should return 400 for invalid UUID', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/itineraries/not-a-uuid?userId=' + VALID_UUID,
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 400 when userId is missing', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/itineraries/${VALID_UUID}`,
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 404 when itinerary not found', async () => {
    mockGetItinerary.mockRejectedValue(new Error('Itinerary not found'));

    const response = await app.inject({
      method: 'GET',
      url: `/itineraries/${VALID_UUID}?userId=${VALID_UUID}`,
    });

    expect(response.statusCode).toBe(404);
  });
});

describe('GET /itineraries', () => {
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

  it('should list itineraries for a trip', async () => {
    mockGetItinerariesForTrip.mockResolvedValue([
      {
        id: VALID_UUID,
        name: 'Test Itinerary',
        status: 'draft',
        createdAt: '2026-01-01T00:00:00.000Z',
        reelId: VALID_UUID_2,
        dayCount: 1,
        categories: ['restaurant', 'activities'],
        stopCount: 3,
      },
    ]);

    const response = await app.inject({
      method: 'GET',
      url: `/itineraries?tripId=${VALID_UUID_3}&userId=${VALID_UUID}`,
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.itineraries).toHaveLength(1);
  });

  it('should return 400 when tripId is missing', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/itineraries?userId=${VALID_UUID}`,
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 400 when userId is missing', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/itineraries?tripId=${VALID_UUID_3}`,
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 404 when trip not found', async () => {
    mockGetItinerariesForTrip.mockRejectedValue(new Error('Trip not found or access denied'));

    const response = await app.inject({
      method: 'GET',
      url: `/itineraries?tripId=${VALID_UUID_3}&userId=${VALID_UUID}`,
    });

    expect(response.statusCode).toBe(404);
  });

  it('should return itineraries with dayCount, categories, and stopCount', async () => {
    mockGetItinerariesForTrip.mockResolvedValue([
      {
        id: VALID_UUID,
        name: 'Test Itinerary',
        status: 'draft',
        createdAt: '2026-01-01T00:00:00.000Z',
        reelId: VALID_UUID_2,
        dayCount: 3,
        categories: ['restaurant', 'activities'],
        stopCount: 3,
      },
    ]);

    const response = await app.inject({
      method: 'GET',
      url: `/itineraries?tripId=${VALID_UUID_3}&userId=${VALID_UUID}`,
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.itineraries[0].dayCount).toBe(3);
    expect(body.itineraries[0].categories).toEqual(['restaurant', 'activities']);
  });
});

describe('GET /itineraries?includeStops=true', () => {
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

  it('should return itineraries with days and stops when includeStops=true', async () => {
    mockGetItinerariesWithStops.mockResolvedValue([
      {
        id: VALID_UUID,
        name: 'Test Itinerary',
        status: 'confirmed',
        createdAt: '2026-01-01T00:00:00.000Z',
        reelId: VALID_UUID_2,
        dayCount: 1,
        categories: ['activities', 'activities'],
        stopCount: 2,
        days: [
          {
            id: VALID_UUID_4,
            dayNumber: 1,
            name: null,
            plannedDate: null,
            stops: [
              {
                id: 'stop-1',
                orderIndex: 0,
                distanceToNextKm: 2.5,
                userNotes: null,
                location: {
                  id: 'loc-1',
                  name: 'Eiffel Tower',
                  lat: 48.8584,
                  lng: 2.2945,
                  placeId: 'ChIJ1',
                  category: 'activities',
                  city: 'Paris',
                  country: 'France',
                },
              },
              {
                id: 'stop-2',
                orderIndex: 1,
                distanceToNextKm: null,
                userNotes: null,
                location: {
                  id: 'loc-2',
                  name: 'Louvre Museum',
                  lat: 48.8606,
                  lng: 2.3376,
                  placeId: 'ChIJ2',
                  category: 'activities',
                  city: 'Paris',
                  country: 'France',
                },
              },
            ],
          },
        ],
      },
    ]);

    const response = await app.inject({
      method: 'GET',
      url: `/itineraries?tripId=${VALID_UUID_3}&userId=${VALID_UUID}&includeStops=true`,
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.itineraries).toHaveLength(1);
    expect(body.itineraries[0].days).toHaveLength(1);
    expect(body.itineraries[0].days[0].stops).toHaveLength(2);
    expect(body.itineraries[0].days[0].stops[0].location.name).toBe('Eiffel Tower');
    expect(mockGetItinerariesWithStops).toHaveBeenCalledWith(VALID_UUID_3, VALID_UUID);
    expect(mockGetItinerariesForTrip).not.toHaveBeenCalled();
  });

  it('should call getItinerariesForTrip when includeStops is not provided', async () => {
    mockGetItinerariesForTrip.mockResolvedValue([
      {
        id: VALID_UUID,
        name: 'Test Itinerary',
        status: 'draft',
        createdAt: '2026-01-01T00:00:00.000Z',
        reelId: VALID_UUID_2,
        dayCount: 1,
        categories: [],
        stopCount: 0,
      },
    ]);

    const response = await app.inject({
      method: 'GET',
      url: `/itineraries?tripId=${VALID_UUID_3}&userId=${VALID_UUID}`,
    });

    expect(response.statusCode).toBe(200);
    expect(mockGetItinerariesForTrip).toHaveBeenCalledWith(VALID_UUID_3, VALID_UUID);
    expect(mockGetItinerariesWithStops).not.toHaveBeenCalled();
  });

  it('should handle empty itineraries with includeStops=true', async () => {
    mockGetItinerariesWithStops.mockResolvedValue([]);

    const response = await app.inject({
      method: 'GET',
      url: `/itineraries?tripId=${VALID_UUID_3}&userId=${VALID_UUID}&includeStops=true`,
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.itineraries).toHaveLength(0);
  });
});

describe('PATCH /itineraries/:id', () => {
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

  it('should update name successfully', async () => {
    mockUpdateItinerary.mockResolvedValue({
      id: VALID_UUID,
      name: 'Updated Name',
    });

    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}`,
      payload: {
        userId: VALID_UUID,
        name: 'Updated Name',
      },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.itinerary.name).toBe('Updated Name');
    expect(mockUpdateItinerary).toHaveBeenCalledWith(
      VALID_UUID,
      VALID_UUID,
      { name: 'Updated Name' }
    );
  });

  it('should return 400 for invalid UUID', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/itineraries/not-a-uuid',
      payload: {
        userId: VALID_UUID,
        name: 'Updated',
      },
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 400 for missing userId', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}`,
      payload: {
        name: 'Updated',
      },
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 400 when name is not provided', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}`,
      payload: {
        userId: VALID_UUID,
      },
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 404 when itinerary not found', async () => {
    mockUpdateItinerary.mockRejectedValue(new Error('Itinerary not found'));

    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}`,
      payload: {
        userId: VALID_UUID,
        name: 'Updated',
      },
    });

    expect(response.statusCode).toBe(404);
  });

  it('should return 403 when access denied', async () => {
    mockUpdateItinerary.mockRejectedValue(new Error('Access denied'));

    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}`,
      payload: {
        userId: VALID_UUID,
        name: 'Updated',
      },
    });

    expect(response.statusCode).toBe(403);
  });

  it('should return 500 for unexpected errors', async () => {
    mockUpdateItinerary.mockRejectedValue(new Error('Database connection failed'));

    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}`,
      payload: {
        userId: VALID_UUID,
        name: 'Updated',
      },
    });

    expect(response.statusCode).toBe(500);
  });
});

describe('POST /itineraries/:id/stops', () => {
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

  const mockStopResponse = {
    id: 'stop-3',
    orderIndex: 2,
    distanceToNextKm: null,
    userNotes: null,
    location: {
      id: 'loc-3',
      name: 'Notre Dame',
      lat: 48.8530,
      lng: 2.3499,
      placeId: 'ChIJ3',
      category: 'activities',
      city: 'Paris',
      country: 'France',
    },
  };

  it('should add a stop successfully', async () => {
    mockAddStop.mockResolvedValue(mockStopResponse);

    const response = await app.inject({
      method: 'POST',
      url: `/itineraries/${VALID_UUID}/stops`,
      payload: {
        userId: VALID_UUID_2,
        dayId: VALID_UUID_4,
        placeId: 'ChIJ3',
        name: 'Notre Dame',
        lat: 48.8530,
        lng: 2.3499,
        category: 'activities',
        city: 'Paris',
        country: 'France',
      },
    });

    expect(response.statusCode).toBe(201);
    const body = JSON.parse(response.body);
    expect(body.stop).toBeDefined();
    expect(body.stop.id).toBe('stop-3');
    expect(body.stop.location.name).toBe('Notre Dame');
    expect(mockAddStop).toHaveBeenCalledWith({
      itineraryId: VALID_UUID,
      dayId: VALID_UUID_4,
      userId: VALID_UUID_2,
      placeId: 'ChIJ3',
      name: 'Notre Dame',
      lat: 48.8530,
      lng: 2.3499,
      category: 'activities',
      city: 'Paris',
      country: 'France',
    });
  });

  it('should return 400 for invalid itinerary UUID', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/itineraries/not-a-uuid/stops',
      payload: {
        userId: VALID_UUID_2,
        dayId: VALID_UUID_4,
        placeId: 'ChIJ3',
        name: 'Notre Dame',
        lat: 48.8530,
        lng: 2.3499,
        category: 'activities',
      },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('id must be a valid UUID');
  });

  it('should return 400 for missing required fields (dayId)', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/itineraries/${VALID_UUID}/stops`,
      payload: {
        userId: VALID_UUID_2,
        placeId: 'ChIJ3',
        name: 'Notre Dame',
        lat: 48.8530,
        lng: 2.3499,
        category: 'activities',
      },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('Validation failed');
  });

  it('should return 404 when itinerary not found', async () => {
    mockAddStop.mockRejectedValue(new Error('Itinerary not found'));

    const response = await app.inject({
      method: 'POST',
      url: `/itineraries/${VALID_UUID}/stops`,
      payload: {
        userId: VALID_UUID_2,
        dayId: VALID_UUID_4,
        placeId: 'ChIJ3',
        name: 'Notre Dame',
        lat: 48.8530,
        lng: 2.3499,
        category: 'activities',
      },
    });

    expect(response.statusCode).toBe(404);
    const body = JSON.parse(response.body);
    expect(body.error).toContain('not found');
  });

  it('should return 500 for unexpected errors', async () => {
    mockAddStop.mockRejectedValue(new Error('Database connection failed'));

    const response = await app.inject({
      method: 'POST',
      url: `/itineraries/${VALID_UUID}/stops`,
      payload: {
        userId: VALID_UUID_2,
        dayId: VALID_UUID_4,
        placeId: 'ChIJ3',
        name: 'Notre Dame',
        lat: 48.8530,
        lng: 2.3499,
        category: 'activities',
      },
    });

    expect(response.statusCode).toBe(500);
  });
});

describe('DELETE /itineraries/:id/stops/:stopId', () => {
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

  it('should remove a stop successfully', async () => {
    mockRemoveStop.mockResolvedValue(undefined);

    const response = await app.inject({
      method: 'DELETE',
      url: `/itineraries/${VALID_UUID}/stops/${VALID_UUID_2}?userId=${VALID_UUID_3}`,
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.success).toBe(true);
    expect(mockRemoveStop).toHaveBeenCalledWith({
      itineraryId: VALID_UUID,
      stopId: VALID_UUID_2,
      userId: VALID_UUID_3,
    });
  });

  it('should return 400 for invalid itinerary UUID', async () => {
    const response = await app.inject({
      method: 'DELETE',
      url: `/itineraries/not-a-uuid/stops/${VALID_UUID_2}?userId=${VALID_UUID_3}`,
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('id must be a valid UUID');
  });

  it('should return 400 for invalid stop UUID', async () => {
    const response = await app.inject({
      method: 'DELETE',
      url: `/itineraries/${VALID_UUID}/stops/not-a-uuid?userId=${VALID_UUID_3}`,
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('stopId must be a valid UUID');
  });

  it('should return 400 for missing userId query param', async () => {
    const response = await app.inject({
      method: 'DELETE',
      url: `/itineraries/${VALID_UUID}/stops/${VALID_UUID_2}`,
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('userId query parameter is required and must be a valid UUID');
  });

  it('should return 404 when stop not found', async () => {
    mockRemoveStop.mockRejectedValue(new Error('Stop not found'));

    const response = await app.inject({
      method: 'DELETE',
      url: `/itineraries/${VALID_UUID}/stops/${VALID_UUID_2}?userId=${VALID_UUID_3}`,
    });

    expect(response.statusCode).toBe(404);
    const body = JSON.parse(response.body);
    expect(body.error).toContain('not found');
  });

  it('should return 500 for unexpected errors', async () => {
    mockRemoveStop.mockRejectedValue(new Error('Database connection failed'));

    const response = await app.inject({
      method: 'DELETE',
      url: `/itineraries/${VALID_UUID}/stops/${VALID_UUID_2}?userId=${VALID_UUID_3}`,
    });

    expect(response.statusCode).toBe(500);
  });
});

describe('PATCH /itineraries/:id/stops/reorder', () => {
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

  it('should reorder stops successfully', async () => {
    mockReorderStops.mockResolvedValue(undefined);

    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}/stops/reorder`,
      payload: {
        userId: VALID_UUID_2,
        dayId: VALID_UUID_4,
        stopIds: [VALID_UUID_3, VALID_UUID_2, VALID_UUID],
      },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.success).toBe(true);
    expect(mockReorderStops).toHaveBeenCalledWith({
      itineraryId: VALID_UUID,
      dayId: VALID_UUID_4,
      userId: VALID_UUID_2,
      stopIds: [VALID_UUID_3, VALID_UUID_2, VALID_UUID],
    });
  });

  it('should return 400 for invalid itinerary UUID', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/itineraries/not-a-uuid/stops/reorder',
      payload: {
        userId: VALID_UUID_2,
        dayId: VALID_UUID_4,
        stopIds: [VALID_UUID_3, VALID_UUID_2, VALID_UUID],
      },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('id must be a valid UUID');
  });

  it('should return 400 for missing userId', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}/stops/reorder`,
      payload: {
        dayId: VALID_UUID_4,
        stopIds: [VALID_UUID_3, VALID_UUID_2, VALID_UUID],
      },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('Validation failed');
  });

  it('should return 400 for missing dayId', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}/stops/reorder`,
      payload: {
        userId: VALID_UUID_2,
        stopIds: [VALID_UUID_3, VALID_UUID_2, VALID_UUID],
      },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('Validation failed');
  });

  it('should return 404 when itinerary not found', async () => {
    mockReorderStops.mockRejectedValue(new Error('Itinerary not found'));

    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}/stops/reorder`,
      payload: {
        userId: VALID_UUID_2,
        dayId: VALID_UUID_4,
        stopIds: [VALID_UUID_3, VALID_UUID_2, VALID_UUID],
      },
    });

    expect(response.statusCode).toBe(404);
    const body = JSON.parse(response.body);
    expect(body.error).toContain('not found');
  });

  it('should return 500 for unexpected errors', async () => {
    mockReorderStops.mockRejectedValue(new Error('Database connection failed'));

    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}/stops/reorder`,
      payload: {
        userId: VALID_UUID_2,
        dayId: VALID_UUID_4,
        stopIds: [VALID_UUID_3, VALID_UUID_2, VALID_UUID],
      },
    });

    expect(response.statusCode).toBe(500);
  });
});

describe('POST /itineraries/confirm', () => {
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

  const validPayload = {
    tripId: VALID_UUID_3,
    reelId: VALID_UUID_2,
    userId: VALID_UUID,
    itineraryName: 'Paris Day Trip',
    days: [
      {
        dayNumber: 1,
        name: 'Day 1',
        plannedDate: '2026-06-15',
        stops: [
          { locationId: VALID_UUID, orderIndex: 0, userNotes: null },
          { locationId: VALID_UUID_2, orderIndex: 1, userNotes: 'Must visit!' },
        ],
      },
    ],
  };

  it('should create a confirmed itinerary with days successfully', async () => {
    const confirmedItinerary = {
      ...mockItineraryResponse,
      status: 'confirmed',
      name: 'Paris Day Trip',
    };
    mockCreateConfirmedItinerary.mockResolvedValue(confirmedItinerary);

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries/confirm',
      payload: validPayload,
    });

    expect(response.statusCode).toBe(201);
    const body = JSON.parse(response.body);
    expect(body.itinerary).toBeDefined();
    expect(body.itinerary.status).toBe('confirmed');
    expect(body.itinerary.name).toBe('Paris Day Trip');
    expect(mockCreateConfirmedItinerary).toHaveBeenCalledWith({
      tripId: VALID_UUID_3,
      reelId: VALID_UUID_2,
      userId: VALID_UUID,
      itineraryName: 'Paris Day Trip',
      days: [
        {
          dayNumber: 1,
          name: 'Day 1',
          plannedDate: '2026-06-15',
          stops: [
            { locationId: VALID_UUID, orderIndex: 0, userNotes: null },
            { locationId: VALID_UUID_2, orderIndex: 1, userNotes: 'Must visit!' },
          ],
        },
      ],
    });
  });

  it('should return 400 for invalid body', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/itineraries/confirm',
      payload: { tripId: 'not-a-uuid' },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toContain('Validation failed');
  });

  it('should return 400 for empty days array', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/itineraries/confirm',
      payload: {
        ...validPayload,
        days: [],
      },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toContain('Validation failed');
  });

  it('should return 404 when trip not found', async () => {
    mockCreateConfirmedItinerary.mockRejectedValue(new Error('Trip not found or access denied'));

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries/confirm',
      payload: validPayload,
    });

    expect(response.statusCode).toBe(404);
  });

  it('should return 422 when no confirmed locations', async () => {
    mockCreateConfirmedItinerary.mockRejectedValue(
      new Error('No confirmed locations with geocoding data found')
    );

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries/confirm',
      payload: validPayload,
    });

    expect(response.statusCode).toBe(422);
  });

  it('should return 500 for unexpected errors', async () => {
    mockCreateConfirmedItinerary.mockRejectedValue(new Error('Database connection failed'));

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries/confirm',
      payload: validPayload,
    });

    expect(response.statusCode).toBe(500);
  });
});

describe('Day Management Endpoints', () => {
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

  describe('POST /itineraries/:id/days', () => {
    it('should add a day successfully', async () => {
      mockAddDay.mockResolvedValue({
        id: VALID_UUID_4,
        dayNumber: 2,
        name: 'Day 2',
        plannedDate: null,
        stops: [],
      });

      const response = await app.inject({
        method: 'POST',
        url: `/itineraries/${VALID_UUID}/days`,
        payload: {
          userId: VALID_UUID_2,
          name: 'Day 2',
        },
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.day).toBeDefined();
      expect(body.day.dayNumber).toBe(2);
    });

    it('should return 404 when itinerary not found', async () => {
      mockAddDay.mockRejectedValue(new Error('Itinerary not found'));

      const response = await app.inject({
        method: 'POST',
        url: `/itineraries/${VALID_UUID}/days`,
        payload: {
          userId: VALID_UUID_2,
        },
      });

      expect(response.statusCode).toBe(404);
    });
  });

  describe('DELETE /itineraries/:id/days/:dayId', () => {
    it('should remove a day successfully', async () => {
      mockRemoveDay.mockResolvedValue(undefined);

      const response = await app.inject({
        method: 'DELETE',
        url: `/itineraries/${VALID_UUID}/days/${VALID_UUID_4}?userId=${VALID_UUID_2}`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
    });

    it('should return 400 for invalid dayId', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: `/itineraries/${VALID_UUID}/days/not-a-uuid?userId=${VALID_UUID_2}`,
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('PATCH /itineraries/:id/days/:dayId', () => {
    it('should update a day successfully', async () => {
      mockUpdateDay.mockResolvedValue({
        id: VALID_UUID_4,
        dayNumber: 1,
        name: 'Updated Day',
        plannedDate: '2026-06-15',
        stops: [],
      });

      const response = await app.inject({
        method: 'PATCH',
        url: `/itineraries/${VALID_UUID}/days/${VALID_UUID_4}`,
        payload: {
          userId: VALID_UUID_2,
          name: 'Updated Day',
          plannedDate: '2026-06-15',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.day.name).toBe('Updated Day');
    });
  });

  describe('PATCH /itineraries/:id/days/reorder', () => {
    it('should reorder days successfully', async () => {
      mockReorderDays.mockResolvedValue(undefined);

      const response = await app.inject({
        method: 'PATCH',
        url: `/itineraries/${VALID_UUID}/days/reorder`,
        payload: {
          userId: VALID_UUID_2,
          dayIds: [VALID_UUID_4, VALID_UUID_3],
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
    });
  });

  describe('PATCH /itineraries/:id/stops/:stopId/move', () => {
    it('should move a stop between days successfully', async () => {
      mockMoveStopBetweenDays.mockResolvedValue(undefined);

      const response = await app.inject({
        method: 'PATCH',
        url: `/itineraries/${VALID_UUID}/stops/${VALID_UUID_2}/move`,
        payload: {
          userId: VALID_UUID_3,
          targetDayId: VALID_UUID_4,
          targetOrderIndex: 0,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.success).toBe(true);
    });

    it('should return 400 for invalid stopId', async () => {
      const response = await app.inject({
        method: 'PATCH',
        url: `/itineraries/${VALID_UUID}/stops/not-a-uuid/move`,
        payload: {
          userId: VALID_UUID_3,
          targetDayId: VALID_UUID_4,
        },
      });

      expect(response.statusCode).toBe(400);
    });
  });
});
