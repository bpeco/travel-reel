import '../setup';
import { buildApp } from '../../src/app';
import { FastifyInstance } from 'fastify';

// Mock the itinerary service
jest.mock('../../src/services/itinerary.service', () => ({
  createItinerary: jest.fn(),
  createConfirmedItinerary: jest.fn(),
  getItinerary: jest.fn(),
  getItinerariesForTrip: jest.fn(),
  updateItinerary: jest.fn(),
  addStop: jest.fn(),
  removeStop: jest.fn(),
  reorderStops: jest.fn(),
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
  updateItinerary,
  addStop,
  removeStop,
  reorderStops,
} from '../../src/services/itinerary.service';

const mockCreateItinerary = createItinerary as jest.MockedFunction<typeof createItinerary>;
const mockCreateConfirmedItinerary = createConfirmedItinerary as jest.MockedFunction<typeof createConfirmedItinerary>;
const mockGetItinerary = getItinerary as jest.MockedFunction<typeof getItinerary>;
const mockGetItinerariesForTrip = getItinerariesForTrip as jest.MockedFunction<typeof getItinerariesForTrip>;
const mockUpdateItinerary = updateItinerary as jest.MockedFunction<typeof updateItinerary>;
const mockAddStop = addStop as jest.MockedFunction<typeof addStop>;
const mockRemoveStop = removeStop as jest.MockedFunction<typeof removeStop>;
const mockReorderStops = reorderStops as jest.MockedFunction<typeof reorderStops>;

const VALID_UUID = '00000000-0000-0000-0000-000000000001';
const VALID_UUID_2 = '00000000-0000-0000-0000-000000000002';
const VALID_UUID_3 = '00000000-0000-0000-0000-000000000003';

const mockItineraryResponse = {
  id: VALID_UUID,
  name: 'Test Trip Itinerary',
  status: 'draft',
  reelId: VALID_UUID_2,
  tripId: VALID_UUID_3,
  createdAt: '2026-01-01T00:00:00.000Z',
  plannedDate: null as string | null,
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
        category: 'iconico',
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
        category: 'cultura',
        city: 'Paris',
        country: 'France',
      },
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
    expect(body.itinerary.stops).toHaveLength(2);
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
    expect(body.itinerary.stops).toHaveLength(2);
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
        plannedDate: '2026-03-15',
        categories: ['restaurant', 'iconico'],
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

  it('should return itineraries with plannedDate, categories, and stopCount', async () => {
    mockGetItinerariesForTrip.mockResolvedValue([
      {
        id: VALID_UUID,
        name: 'Test Itinerary',
        status: 'draft',
        createdAt: '2026-01-01T00:00:00.000Z',
        reelId: VALID_UUID_2,
        plannedDate: '2026-03-15',
        categories: ['restaurant', 'iconico'],
        stopCount: 3,
      },
    ]);

    const response = await app.inject({
      method: 'GET',
      url: `/itineraries?tripId=${VALID_UUID_3}&userId=${VALID_UUID}`,
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.itineraries[0].plannedDate).toBe('2026-03-15');
    expect(body.itineraries[0].categories).toEqual(['restaurant', 'iconico']);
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

  it('should update planned date successfully', async () => {
    mockUpdateItinerary.mockResolvedValue({
      id: VALID_UUID,
      plannedDate: '2026-06-15',
      name: 'Test Itinerary',
    });

    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}`,
      payload: {
        userId: VALID_UUID,
        plannedDate: '2026-06-15',
      },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.itinerary.id).toBe(VALID_UUID);
    expect(body.itinerary.plannedDate).toBe('2026-06-15');
    expect(mockUpdateItinerary).toHaveBeenCalledWith(
      VALID_UUID,
      VALID_UUID,
      { plannedDate: '2026-06-15' }
    );
  });

  it('should update name successfully', async () => {
    mockUpdateItinerary.mockResolvedValue({
      id: VALID_UUID,
      plannedDate: null,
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

  it('should update both name and planned date', async () => {
    mockUpdateItinerary.mockResolvedValue({
      id: VALID_UUID,
      plannedDate: '2026-06-15',
      name: 'New Name',
    });

    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}`,
      payload: {
        userId: VALID_UUID,
        plannedDate: '2026-06-15',
        name: 'New Name',
      },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.itinerary.plannedDate).toBe('2026-06-15');
    expect(body.itinerary.name).toBe('New Name');
    expect(mockUpdateItinerary).toHaveBeenCalledWith(
      VALID_UUID,
      VALID_UUID,
      { plannedDate: '2026-06-15', name: 'New Name' }
    );
  });

  it('should allow setting planned date to null', async () => {
    mockUpdateItinerary.mockResolvedValue({
      id: VALID_UUID,
      plannedDate: null,
      name: 'Test Itinerary',
    });

    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}`,
      payload: {
        userId: VALID_UUID,
        plannedDate: null,
      },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.itinerary.plannedDate).toBeNull();
  });

  it('should return 400 for invalid UUID', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/itineraries/not-a-uuid',
      payload: {
        userId: VALID_UUID,
        plannedDate: '2026-06-15',
      },
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 400 for missing userId', async () => {
    const response = await app.inject({
      method: 'PATCH',
      url: `/itineraries/${VALID_UUID}`,
      payload: {
        plannedDate: '2026-06-15',
      },
    });

    expect(response.statusCode).toBe(400);
  });

  it('should return 400 when neither name nor plannedDate provided', async () => {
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
        plannedDate: '2026-06-15',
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
        plannedDate: '2026-06-15',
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
        plannedDate: '2026-06-15',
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
      category: 'cultura',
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
        placeId: 'ChIJ3',
        name: 'Notre Dame',
        lat: 48.8530,
        lng: 2.3499,
        category: 'cultura',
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
      userId: VALID_UUID_2,
      placeId: 'ChIJ3',
      name: 'Notre Dame',
      lat: 48.8530,
      lng: 2.3499,
      category: 'cultura',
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
        placeId: 'ChIJ3',
        name: 'Notre Dame',
        lat: 48.8530,
        lng: 2.3499,
        category: 'cultura',
      },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body);
    expect(body.error).toBe('id must be a valid UUID');
  });

  it('should return 400 for missing required fields', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/itineraries/${VALID_UUID}/stops`,
      payload: {
        placeId: 'ChIJ3',
        name: 'Notre Dame',
        lat: 48.8530,
        lng: 2.3499,
        category: 'cultura',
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
        placeId: 'ChIJ3',
        name: 'Notre Dame',
        lat: 48.8530,
        lng: 2.3499,
        category: 'cultura',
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
        placeId: 'ChIJ3',
        name: 'Notre Dame',
        lat: 48.8530,
        lng: 2.3499,
        category: 'cultura',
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
        stopIds: [VALID_UUID_3, VALID_UUID_2, VALID_UUID],
      },
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.success).toBe(true);
    expect(mockReorderStops).toHaveBeenCalledWith({
      itineraryId: VALID_UUID,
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
    plannedDate: '2026-06-15',
    stops: [
      { locationId: VALID_UUID, orderIndex: 0, userNotes: null },
      { locationId: VALID_UUID_2, orderIndex: 1, userNotes: 'Must visit!' },
    ],
  };

  it('should create a confirmed itinerary successfully', async () => {
    const confirmedItinerary = {
      ...mockItineraryResponse,
      status: 'confirmed',
      name: 'Paris Day Trip',
      plannedDate: '2026-06-15',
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
    expect(body.itinerary.plannedDate).toBe('2026-06-15');
    expect(mockCreateConfirmedItinerary).toHaveBeenCalledWith({
      tripId: VALID_UUID_3,
      reelId: VALID_UUID_2,
      userId: VALID_UUID,
      itineraryName: 'Paris Day Trip',
      plannedDate: '2026-06-15',
      stops: [
        { locationId: VALID_UUID, orderIndex: 0, userNotes: null },
        { locationId: VALID_UUID_2, orderIndex: 1, userNotes: 'Must visit!' },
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

  it('should return 400 for empty stops array', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/itineraries/confirm',
      payload: {
        ...validPayload,
        stops: [],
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
