import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth';
import {
  ConfirmItineraryWithDaysSchema,
  AddDaySchema,
  UpdateDaySchema,
  ReorderDaysSchema,
  MoveStopSchema,
} from '../types/api.types';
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
} from '../services/itinerary.service';

const CreateItinerarySchema = z.object({
  reelId: z.string().uuid('reelId must be a valid UUID'),
  tripId: z.string().uuid('tripId must be a valid UUID'),
  userId: z.string().uuid('userId must be a valid UUID'),
});

export async function itinerariesRoute(app: FastifyInstance): Promise<void> {
  // POST /itineraries — Create optimized itinerary
  app.post('/itineraries', { preHandler: authMiddleware }, async (request, reply) => {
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

  // POST /itineraries/confirm — Create a confirmed itinerary with days and stops
  app.post('/itineraries/confirm', { preHandler: authMiddleware }, async (request, reply) => {
    const parseResult = ConfirmItineraryWithDaysSchema.safeParse(request.body);
    if (!parseResult.success) {
      const fieldErrors = parseResult.error.flatten().fieldErrors;
      const fieldSummary = Object.entries(fieldErrors)
        .map(([field, msgs]) => `${field}: ${(msgs || []).join(', ')}`)
        .join('; ');
      app.log.warn({ body: request.body, fieldErrors }, 'Itinerary confirm validation failed');
      return reply.status(400).send({
        error: `Validation failed: ${fieldSummary}`,
        details: fieldErrors,
      });
    }

    try {
      const itinerary = await createConfirmedItinerary(parseResult.data);
      return reply.status(201).send({ itinerary });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';

      if (message.includes('not found') || message.includes('access denied')) {
        return reply.status(404).send({ error: message });
      }

      if (message.includes('No confirmed')) {
        return reply.status(422).send({ error: message });
      }

      app.log.error({ error }, 'Failed to create confirmed itinerary');
      return reply.status(500).send({ error: message });
    }
  });

  // GET /itineraries/:id — Fetch itinerary with days and stops
  app.get('/itineraries/:id', { preHandler: authMiddleware }, async (request, reply) => {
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
  app.get('/itineraries', { preHandler: authMiddleware }, async (request, reply) => {
    const { tripId, userId, includeStops } = request.query as {
      tripId?: string;
      userId?: string;
      includeStops?: string;
    };

    if (!tripId || !z.string().uuid().safeParse(tripId).success) {
      return reply.status(400).send({ error: 'tripId query parameter is required and must be a valid UUID' });
    }
    if (!userId || !z.string().uuid().safeParse(userId).success) {
      return reply.status(400).send({ error: 'userId query parameter is required and must be a valid UUID' });
    }

    try {
      const withStops = includeStops === 'true';
      const itineraries = withStops
        ? await getItinerariesWithStopsForTrip(tripId, userId)
        : await getItinerariesForTrip(tripId, userId);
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

  // PATCH /itineraries/:id — Update itinerary name
  app.patch('/itineraries/:id', { preHandler: authMiddleware }, async (request, reply) => {
    const { id } = request.params as { id: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }

    const bodySchema = z.object({
      userId: z.string().uuid('userId must be a valid UUID'),
      name: z.string().min(1).max(100).optional(),
    }).refine(
      (data) => data.name !== undefined,
      { message: 'name must be provided' }
    );

    const parseResult = bodySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { userId, name } = parseResult.data;

    try {
      const updates: { name?: string } = {};
      if (name !== undefined) updates.name = name;

      const result = await updateItinerary(id, userId, updates);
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

  // POST /itineraries/:id/stops — Add a stop to a day of an itinerary
  app.post('/itineraries/:id/stops', { preHandler: authMiddleware }, async (request, reply) => {
    const { id } = request.params as { id: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }

    const bodySchema = z.object({
      userId: z.string().uuid('userId must be a valid UUID'),
      dayId: z.string().uuid('dayId must be a valid UUID'),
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

    const { userId, dayId, placeId, name, lat, lng, category, city, country } = parseResult.data;

    try {
      const stop = await addStop({
        itineraryId: id,
        dayId,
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
  app.delete('/itineraries/:id/stops/:stopId', { preHandler: authMiddleware }, async (request, reply) => {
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

  // PATCH /itineraries/:id/stops/reorder — Reorder stops within a day
  app.patch('/itineraries/:id/stops/reorder', { preHandler: authMiddleware }, async (request, reply) => {
    const { id } = request.params as { id: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }

    const bodySchema = z.object({
      userId: z.string().uuid('userId must be a valid UUID'),
      dayId: z.string().uuid('dayId must be a valid UUID'),
      stopIds: z.array(z.string()),
    });

    const parseResult = bodySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { userId, dayId, stopIds } = parseResult.data;

    try {
      await reorderStops({
        itineraryId: id,
        dayId,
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

  // ── Day Management Endpoints ──

  // POST /itineraries/:id/days — Add a day to an itinerary
  app.post('/itineraries/:id/days', { preHandler: authMiddleware }, async (request, reply) => {
    const { id } = request.params as { id: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }

    const parseResult = AddDaySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    try {
      const day = await addDay({
        itineraryId: id,
        userId: parseResult.data.userId,
        name: parseResult.data.name,
        plannedDate: parseResult.data.plannedDate,
      });
      return reply.status(201).send({ day });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      if (message.includes('not found') || message.includes('access denied')) {
        return reply.status(404).send({ error: message });
      }
      app.log.error({ error, id }, 'Failed to add day');
      return reply.status(500).send({ error: message });
    }
  });

  // DELETE /itineraries/:id/days/:dayId — Remove a day
  app.delete('/itineraries/:id/days/:dayId', { preHandler: authMiddleware }, async (request, reply) => {
    const { id, dayId } = request.params as { id: string; dayId: string };
    const { userId } = request.query as { userId?: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }
    if (!z.string().uuid().safeParse(dayId).success) {
      return reply.status(400).send({ error: 'dayId must be a valid UUID' });
    }
    if (!userId || !z.string().uuid().safeParse(userId).success) {
      return reply.status(400).send({ error: 'userId query parameter is required' });
    }

    try {
      await removeDay({ itineraryId: id, dayId, userId });
      return reply.send({ success: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      if (message.includes('not found') || message.includes('access denied')) {
        return reply.status(404).send({ error: message });
      }
      app.log.error({ error, id, dayId }, 'Failed to remove day');
      return reply.status(500).send({ error: message });
    }
  });

  // PATCH /itineraries/:id/days/:dayId — Update a day
  app.patch('/itineraries/:id/days/:dayId', { preHandler: authMiddleware }, async (request, reply) => {
    const { id, dayId } = request.params as { id: string; dayId: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }
    if (!z.string().uuid().safeParse(dayId).success) {
      return reply.status(400).send({ error: 'dayId must be a valid UUID' });
    }

    const parseResult = UpdateDaySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    try {
      const day = await updateDay({
        itineraryId: id,
        dayId,
        userId: parseResult.data.userId,
        name: parseResult.data.name,
        plannedDate: parseResult.data.plannedDate,
      });
      return reply.send({ day });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      if (message.includes('not found') || message.includes('access denied')) {
        return reply.status(404).send({ error: message });
      }
      app.log.error({ error, id, dayId }, 'Failed to update day');
      return reply.status(500).send({ error: message });
    }
  });

  // PATCH /itineraries/:id/days/reorder — Reorder days
  app.patch('/itineraries/:id/days/reorder', { preHandler: authMiddleware }, async (request, reply) => {
    const { id } = request.params as { id: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }

    const parseResult = ReorderDaysSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    try {
      await reorderDays({
        itineraryId: id,
        userId: parseResult.data.userId,
        dayIds: parseResult.data.dayIds,
      });
      return reply.send({ success: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      if (message.includes('not found') || message.includes('access denied')) {
        return reply.status(404).send({ error: message });
      }
      app.log.error({ error, id }, 'Failed to reorder days');
      return reply.status(500).send({ error: message });
    }
  });

  // PATCH /itineraries/:id/stops/:stopId/move — Move stop between days
  app.patch('/itineraries/:id/stops/:stopId/move', { preHandler: authMiddleware }, async (request, reply) => {
    const { id, stopId } = request.params as { id: string; stopId: string };

    if (!z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ error: 'id must be a valid UUID' });
    }
    if (!z.string().uuid().safeParse(stopId).success) {
      return reply.status(400).send({ error: 'stopId must be a valid UUID' });
    }

    const parseResult = MoveStopSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    try {
      await moveStopBetweenDays({
        itineraryId: id,
        stopId,
        targetDayId: parseResult.data.targetDayId,
        userId: parseResult.data.userId,
        targetOrderIndex: parseResult.data.targetOrderIndex,
      });
      return reply.send({ success: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      if (message.includes('not found') || message.includes('access denied')) {
        return reply.status(404).send({ error: message });
      }
      app.log.error({ error, id, stopId }, 'Failed to move stop');
      return reply.status(500).send({ error: message });
    }
  });
}
