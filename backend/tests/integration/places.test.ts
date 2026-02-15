import { buildApp } from '../../src/app';
import { FastifyInstance } from 'fastify';
import * as supabaseService from '../../src/services/supabase.service';
import * as tripPlacesService from '../../src/services/trip-places.service';

jest.mock('../../src/services/supabase.service');
jest.mock('../../src/services/trip-places.service');

describe('Places Routes', () => {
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

  describe('POST /trips/:tripId/places', () => {
    it('should save places to trip', async () => {
      const mockPlaces = [
        {
          id: 'place-1',
          trip_id: 'trip-1',
          location_id: 'loc-1',
          category: 'gastronomy',
          creator_tip: 'Best pizza!',
          source: 'reel_extraction' as const,
          reel_id: 'reel-1',
          created_at: '2023-01-01',
          deleted_at: null,
        },
      ];

      jest.spyOn(supabaseService, 'validateTripOwnership').mockResolvedValue(true);
      jest.spyOn(tripPlacesService, 'bulkSavePlaces').mockResolvedValue(mockPlaces);

      const response = await app.inject({
        method: 'POST',
        url: '/trips/d290f1ee-6c54-4b01-90e6-d701748f0851/places',
        payload: {
          userId: 'd290f1ee-6c54-4b01-90e6-d701748f0852',
          reelId: 'd290f1ee-6c54-4b01-90e6-d701748f0853',
          places: [
            {
              locationId: 'd290f1ee-6c54-4b01-90e6-d701748f0854',
              category: 'gastronomy',
              creatorTip: 'Best pizza!',
            },
          ],
        },
      });

      expect(response.statusCode).toBe(201);
      expect(JSON.parse(response.body)).toEqual({
        places: mockPlaces,
      });
      expect(tripPlacesService.bulkSavePlaces).toHaveBeenCalledWith({
        tripId: 'd290f1ee-6c54-4b01-90e6-d701748f0851',
        reelId: 'd290f1ee-6c54-4b01-90e6-d701748f0853',
        places: [
          {
            locationId: 'd290f1ee-6c54-4b01-90e6-d701748f0854',
            category: 'gastronomy',
            creatorTip: 'Best pizza!',
          },
        ],
      });
    });

    it('should save places without reelId (manual)', async () => {
      const mockPlaces = [
        {
          id: 'place-1',
          trip_id: 'trip-1',
          location_id: 'loc-1',
          category: 'activities',
          creator_tip: null,
          source: 'manual' as const,
          reel_id: null,
          created_at: '2023-01-01',
          deleted_at: null,
        },
      ];

      jest.spyOn(supabaseService, 'validateTripOwnership').mockResolvedValue(true);
      jest.spyOn(tripPlacesService, 'bulkSavePlaces').mockResolvedValue(mockPlaces);

      const response = await app.inject({
        method: 'POST',
        url: '/trips/d290f1ee-6c54-4b01-90e6-d701748f0851/places',
        payload: {
          userId: 'd290f1ee-6c54-4b01-90e6-d701748f0852',
          places: [
            {
              locationId: 'd290f1ee-6c54-4b01-90e6-d701748f0854',
              category: 'activities',
            },
          ],
        },
      });

      expect(response.statusCode).toBe(201);
      expect(tripPlacesService.bulkSavePlaces).toHaveBeenCalledWith({
        tripId: 'd290f1ee-6c54-4b01-90e6-d701748f0851',
        reelId: undefined,
        places: [
          {
            locationId: 'd290f1ee-6c54-4b01-90e6-d701748f0854',
            category: 'activities',
          },
        ],
      });
    });

    it('should reject invalid tripId', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/trips/invalid-uuid/places',
        payload: {
          userId: 'user-1',
          places: [
            {
              locationId: 'loc-1',
              category: 'gastronomy',
            },
          ],
        },
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body)).toEqual({
        error: 'tripId must be a valid UUID',
      });
    });

    it('should reject invalid category', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/trips/d290f1ee-6c54-4b01-90e6-d701748f0851/places',
        payload: {
          userId: 'user-1',
          places: [
            {
              locationId: 'd290f1ee-6c54-4b01-90e6-d701748f0851',
              category: 'invalid-category',
            },
          ],
        },
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body)).toHaveProperty('error', 'Validation failed');
    });

    it('should reject if trip not owned by user', async () => {
      jest.spyOn(supabaseService, 'validateTripOwnership').mockResolvedValue(false);

      const response = await app.inject({
        method: 'POST',
        url: '/trips/d290f1ee-6c54-4b01-90e6-d701748f0851/places',
        payload: {
          userId: 'd290f1ee-6c54-4b01-90e6-d701748f0852',
          places: [
            {
              locationId: 'd290f1ee-6c54-4b01-90e6-d701748f0854',
              category: 'gastronomy',
            },
          ],
        },
      });

      expect(response.statusCode).toBe(403);
      expect(JSON.parse(response.body)).toEqual({
        error: 'Trip not found or access denied',
      });
    });

    it('should require at least one place', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/trips/d290f1ee-6c54-4b01-90e6-d701748f0851/places',
        payload: {
          userId: 'user-1',
          places: [],
        },
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body)).toHaveProperty('error', 'Validation failed');
    });
  });

  describe('GET /trips/:tripId/places', () => {
    it('should list all places', async () => {
      const mockPlaces = [
        {
          id: 'place-1',
          trip_id: 'trip-1',
          location_id: 'loc-1',
          category: 'gastronomy',
          creator_tip: 'Best pizza!',
          source: 'reel_extraction' as const,
          reel_id: 'reel-1',
          created_at: '2023-01-01',
          deleted_at: null,
          location: {
            name: 'Pizza Place',
            lat: 40.7128,
            lng: -74.006,
            google_place_id: 'place-123',
            category: 'restaurant',
            city: 'New York',
            country: 'USA',
            photo_url: 'https://example.com/photo.jpg',
            rating: 4.5,
            price_level: 2,
          },
        },
      ];

      jest.spyOn(supabaseService, 'validateTripOwnership').mockResolvedValue(true);
      jest.spyOn(tripPlacesService, 'listTripPlaces').mockResolvedValue(mockPlaces);

      const response = await app.inject({
        method: 'GET',
        url: '/trips/d290f1ee-6c54-4b01-90e6-d701748f0851/places',
        query: {
          userId: 'd290f1ee-6c54-4b01-90e6-d701748f0852',
        },
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body)).toEqual({
        places: mockPlaces,
      });
      expect(tripPlacesService.listTripPlaces).toHaveBeenCalledWith('d290f1ee-6c54-4b01-90e6-d701748f0851', undefined);
    });

    it('should filter by category', async () => {
      const mockPlaces: any[] = [];

      jest.spyOn(supabaseService, 'validateTripOwnership').mockResolvedValue(true);
      jest.spyOn(tripPlacesService, 'listTripPlaces').mockResolvedValue(mockPlaces);

      const response = await app.inject({
        method: 'GET',
        url: '/trips/d290f1ee-6c54-4b01-90e6-d701748f0851/places',
        query: {
          userId: 'd290f1ee-6c54-4b01-90e6-d701748f0852',
          category: 'gastronomy',
        },
      });

      expect(response.statusCode).toBe(200);
      expect(tripPlacesService.listTripPlaces).toHaveBeenCalledWith('d290f1ee-6c54-4b01-90e6-d701748f0851', 'gastronomy');
    });

    it('should reject if trip not owned by user', async () => {
      jest.spyOn(supabaseService, 'validateTripOwnership').mockResolvedValue(false);

      const response = await app.inject({
        method: 'GET',
        url: '/trips/d290f1ee-6c54-4b01-90e6-d701748f0851/places',
        query: {
          userId: 'd290f1ee-6c54-4b01-90e6-d701748f0852',
        },
      });

      expect(response.statusCode).toBe(403);
    });
  });

  describe('DELETE /trips/:tripId/places/:id', () => {
    it('should soft-delete a place', async () => {
      jest.spyOn(supabaseService, 'validateTripOwnership').mockResolvedValue(true);
      jest.spyOn(tripPlacesService, 'deleteTripPlace').mockResolvedValue(undefined);

      const response = await app.inject({
        method: 'DELETE',
        url: '/trips/d290f1ee-6c54-4b01-90e6-d701748f0851/places/d290f1ee-6c54-4b01-90e6-d701748f0852',
        query: {
          userId: 'd290f1ee-6c54-4b01-90e6-d701748f0853',
        },
      });

      expect(response.statusCode).toBe(204);
      expect(tripPlacesService.deleteTripPlace).toHaveBeenCalledWith('d290f1ee-6c54-4b01-90e6-d701748f0852');
    });

    it('should reject invalid place id', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: '/trips/d290f1ee-6c54-4b01-90e6-d701748f0851/places/invalid-uuid',
        query: {
          userId: 'user-1',
        },
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body)).toEqual({
        error: 'id must be a valid UUID',
      });
    });

    it('should reject if trip not owned by user', async () => {
      jest.spyOn(supabaseService, 'validateTripOwnership').mockResolvedValue(false);

      const response = await app.inject({
        method: 'DELETE',
        url: '/trips/d290f1ee-6c54-4b01-90e6-d701748f0851/places/d290f1ee-6c54-4b01-90e6-d701748f0852',
        query: {
          userId: 'd290f1ee-6c54-4b01-90e6-d701748f0853',
        },
      });

      expect(response.statusCode).toBe(403);
    });
  });
});
