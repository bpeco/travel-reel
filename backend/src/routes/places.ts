import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth';
import { validateTripOwnership } from '../services/supabase.service';
import {
  bulkSavePlaces,
  listTripPlaces,
  deleteTripPlace,
} from '../services/trip-places.service';

const BulkSavePlacesSchema = z.object({
  userId: z.string().uuid('userId must be a valid UUID'),
  reelId: z.string().uuid('reelId must be a valid UUID').optional(),
  places: z
    .array(
      z.object({
        locationId: z.string().uuid('locationId must be a valid UUID'),
        category: z.enum([
          'gastronomy',
          'landmarks',
          'culture',
          'activities',
          'shopping',
          'nightlife',
          'nature',
          'destination',
        ]),
        creatorTip: z.string().max(500).optional(),
      })
    )
    .min(1, 'At least one place is required'),
});

const ListPlacesQuerySchema = z.object({
  userId: z.string().uuid('userId must be a valid UUID'),
  category: z
    .enum(['gastronomy', 'landmarks', 'culture', 'activities', 'shopping', 'nightlife', 'nature', 'destination'])
    .optional(),
});

const DeletePlaceQuerySchema = z.object({
  userId: z.string().uuid('userId must be a valid UUID'),
});

export async function placesRoute(app: FastifyInstance): Promise<void> {
  // POST /trips/:tripId/places — Bulk save places to trip
  app.post('/trips/:tripId/places', { preHandler: authMiddleware }, async (request, reply) => {
    const { tripId } = request.params as { tripId: string };

    // Validate tripId is UUID
    if (!z.string().uuid().safeParse(tripId).success) {
      return reply.status(400).send({ error: 'tripId must be a valid UUID' });
    }

    // Validate request body
    const parseResult = BulkSavePlacesSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { userId, reelId, places } = parseResult.data;

    try {
      // Validate trip ownership
      const ownsTrip = await validateTripOwnership(tripId, userId);
      if (!ownsTrip) {
        return reply.status(403).send({
          error: 'Trip not found or access denied',
        });
      }

      // Bulk save places
      const savedPlaces = await bulkSavePlaces({
        tripId,
        reelId,
        places,
      });

      return reply.status(201).send({ places: savedPlaces });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      app.log.error({ error, tripId }, 'Failed to save trip places');
      return reply.status(500).send({ error: message });
    }
  });

  // GET /trips/:tripId/places — List saved places (optional category filter)
  app.get('/trips/:tripId/places', { preHandler: authMiddleware }, async (request, reply) => {
    const { tripId } = request.params as { tripId: string };

    // Validate tripId is UUID
    if (!z.string().uuid().safeParse(tripId).success) {
      return reply.status(400).send({ error: 'tripId must be a valid UUID' });
    }

    // Validate query params
    const parseResult = ListPlacesQuerySchema.safeParse(request.query);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { userId, category } = parseResult.data;

    try {
      // Validate trip ownership
      const ownsTrip = await validateTripOwnership(tripId, userId);
      if (!ownsTrip) {
        return reply.status(403).send({
          error: 'Trip not found or access denied',
        });
      }

      // List places
      const places = await listTripPlaces(tripId, category);

      return reply.status(200).send({ places });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      app.log.error({ error, tripId }, 'Failed to list trip places');
      return reply.status(500).send({ error: message });
    }
  });

  // DELETE /trips/:tripId/places/:id — Soft-delete a saved place
  app.delete('/trips/:tripId/places/:id', { preHandler: authMiddleware }, async (request, reply) => {
    const { tripId, id } = request.params as { tripId: string; id: string };

    // Validate UUIDs
    if (!z.string().uuid().safeParse(tripId).success) {
      return reply.status(400).send({ error: 'tripId must be a valid UUID' });
    }
    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }

    // Validate query params
    const parseResult = DeletePlaceQuerySchema.safeParse(request.query);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { userId } = parseResult.data;

    try {
      // Validate trip ownership
      const ownsTrip = await validateTripOwnership(tripId, userId);
      if (!ownsTrip) {
        return reply.status(403).send({
          error: 'Trip not found or access denied',
        });
      }

      // Delete place
      await deleteTripPlace(id);

      return reply.status(204).send();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      app.log.error({ error, tripId, id }, 'Failed to delete trip place');
      return reply.status(500).send({ error: message });
    }
  });
}
