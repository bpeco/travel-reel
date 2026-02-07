import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createItinerary,
  getItinerary,
  getItinerariesForTrip,
  updateItineraryPlannedDate,
  addStop,
  removeStop,
  reorderStops,
} from '../services/itinerary.service';

const CreateItinerarySchema = z.object({
  reelId: z.string().uuid('reelId must be a valid UUID'),
  tripId: z.string().uuid('tripId must be a valid UUID'),
  userId: z.string().uuid('userId must be a valid UUID'),
});

export async function itinerariesRoute(app: FastifyInstance): Promise<void> {
  // POST /itineraries — Create optimized itinerary
  app.post('/itineraries', async (request, reply) => {
    const parseResult = CreateItinerarySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { reelId, tripId, userId } = parseResult.data;

    try {
      const itinerary = await createItinerary({ reelId, tripId, userId });
      return reply.status(201).send({ itinerary });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';

      if (message.includes('not found') || message.includes('access denied')) {
        return reply.status(404).send({ error: message });
      }
      if (message.includes('No confirmed locations')) {
        return reply.status(422).send({ error: message });
      }

      app.log.error({ error, reelId, tripId }, 'Failed to create itinerary');
      return reply.status(500).send({ error: message });
    }
  });

  // GET /itineraries/:id — Fetch itinerary with stops
  app.get('/itineraries/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const { userId } = request.query as { userId?: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }
    if (!userId || !z.string().uuid().safeParse(userId).success) {
      return reply.status(400).send({ error: 'userId query parameter is required and must be a valid UUID' });
    }

    try {
      const itinerary = await getItinerary(id, userId);
      return reply.send({ itinerary });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';

      if (message.includes('not found') || message.includes('Access denied')) {
        return reply.status(404).send({ error: message });
      }

      app.log.error({ error, id }, 'Failed to fetch itinerary');
      return reply.status(500).send({ error: message });
    }
  });

  // GET /itineraries — List itineraries for a trip
  app.get('/itineraries', async (request, reply) => {
    const { tripId, userId } = request.query as { tripId?: string; userId?: string };

    if (!tripId || !z.string().uuid().safeParse(tripId).success) {
      return reply.status(400).send({ error: 'tripId query parameter is required and must be a valid UUID' });
    }
    if (!userId || !z.string().uuid().safeParse(userId).success) {
      return reply.status(400).send({ error: 'userId query parameter is required and must be a valid UUID' });
    }

    try {
      const itineraries = await getItinerariesForTrip(tripId, userId);
      return reply.send({ itineraries });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';

      if (message.includes('not found') || message.includes('access denied')) {
        return reply.status(404).send({ error: message });
      }

      app.log.error({ error, tripId }, 'Failed to list itineraries');
      return reply.status(500).send({ error: message });
    }
  });

  // PATCH /itineraries/:id — Update itinerary (planned_date)
  app.patch('/itineraries/:id', async (request, reply) => {
    const { id } = request.params as { id: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }

    const bodySchema = z.object({
      userId: z.string().uuid('userId must be a valid UUID'),
      plannedDate: z.string().nullable(),
    });

    const parseResult = bodySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { userId, plannedDate } = parseResult.data;

    try {
      const result = await updateItineraryPlannedDate(id, userId, plannedDate);
      return reply.send({ itinerary: result });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';

      if (message.includes('not found')) {
        return reply.status(404).send({ error: message });
      }
      if (message.includes('Access denied')) {
        return reply.status(403).send({ error: message });
      }

      app.log.error({ error, id }, 'Failed to update itinerary');
      return reply.status(500).send({ error: message });
    }
  });

  // POST /itineraries/:id/stops — Add a stop to an itinerary
  app.post('/itineraries/:id/stops', async (request, reply) => {
    const { id } = request.params as { id: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }

    const bodySchema = z.object({
      userId: z.string().uuid('userId must be a valid UUID'),
      placeId: z.string(),
      name: z.string(),
      lat: z.number(),
      lng: z.number(),
      category: z.string(),
      city: z.string().optional(),
      country: z.string().optional(),
    });

    const parseResult = bodySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { userId, placeId, name, lat, lng, category, city, country } = parseResult.data;

    try {
      const stop = await addStop({
        itineraryId: id,
        userId,
        placeId,
        name,
        lat,
        lng,
        category,
        city,
        country,
      });
      return reply.status(201).send({ stop });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';

      if (message.includes('not found') || message.includes('access denied')) {
        return reply.status(404).send({ error: message });
      }

      app.log.error({ error, id }, 'Failed to add stop');
      return reply.status(500).send({ error: message });
    }
  });

  // DELETE /itineraries/:id/stops/:stopId — Remove a stop from an itinerary
  app.delete('/itineraries/:id/stops/:stopId', async (request, reply) => {
    const { id, stopId } = request.params as { id: string; stopId: string };
    const { userId } = request.query as { userId?: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }
    if (!z.string().uuid().safeParse(stopId).success) {
      return reply.status(400).send({ error: 'stopId must be a valid UUID' });
    }
    if (!userId || !z.string().uuid().safeParse(userId).success) {
      return reply.status(400).send({ error: 'userId query parameter is required and must be a valid UUID' });
    }

    try {
      await removeStop({
        itineraryId: id,
        stopId,
        userId,
      });
      return reply.send({ success: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';

      if (message.includes('not found') || message.includes('access denied')) {
        return reply.status(404).send({ error: message });
      }

      app.log.error({ error, id, stopId }, 'Failed to remove stop');
      return reply.status(500).send({ error: message });
    }
  });

  // PATCH /itineraries/:id/stops/reorder — Reorder stops in an itinerary
  app.patch('/itineraries/:id/stops/reorder', async (request, reply) => {
    const { id } = request.params as { id: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }

    const bodySchema = z.object({
      userId: z.string().uuid('userId must be a valid UUID'),
      stopIds: z.array(z.string()),
    });

    const parseResult = bodySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { userId, stopIds } = parseResult.data;

    try {
      await reorderStops({
        itineraryId: id,
        userId,
        stopIds,
      });
      return reply.send({ success: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';

      if (message.includes('not found') || message.includes('access denied')) {
        return reply.status(404).send({ error: message });
      }

      app.log.error({ error, id }, 'Failed to reorder stops');
      return reply.status(500).send({ error: message });
    }
  });
}
