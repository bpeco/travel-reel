import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth';
import {
  getReelWithTrip,
  validateReelAccess,
  getTripDestination,
  findCachedLocationByName,
  upsertLocation,
  saveReelLocation,
} from '../services/supabase.service';
import { geocodeLocation } from '../services/places.service';
import { sanitizeErrorMessage } from '../utils/error-sanitizer';

const AddLocationRequestSchema = z.object({
  name: z.string().min(1, 'Location name is required').max(200),
  tripId: z.string().uuid('tripId must be a valid UUID'),
});

export async function locationsRoute(app: FastifyInstance): Promise<void> {
  app.post('/reels/:reelId/locations', {
    preHandler: authMiddleware,
    config: {
      rateLimit: {
        max: 20,
        timeWindow: '1 minute',
      },
    },
  }, async (request, reply) => {
    const { reelId } = request.params as { reelId: string };

    // Validate reelId is UUID
    if (!z.string().uuid().safeParse(reelId).success) {
      return reply.status(400).send({ error: 'reelId must be a valid UUID' });
    }

    // Validate request body
    const parseResult = AddLocationRequestSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { name, tripId } = parseResult.data;
    const userId = request.userId;

    try {
      // Get reel and validate it exists
      const reel = await getReelWithTrip(reelId);
      if (!reel) {
        return reply.status(404).send({ error: 'Reel not found' });
      }

      // Validate user has access to this reel via their trips
      const hasAccess = await validateReelAccess(reelId, userId);
      if (!hasAccess) {
        return reply.status(403).send({ error: 'Access denied' });
      }

      // Get trip destination for geographic bias
      const destination = await getTripDestination(tripId);

      // Try cache first (with country bias), then geocode
      let resolvedLocation = await findCachedLocationByName(
        name,
        destination ?? undefined
      );

      if (!resolvedLocation) {
        resolvedLocation = await geocodeLocation(
          name,
          undefined,
          destination ?? undefined
        );
      }

      if (!resolvedLocation) {
        return reply.status(422).send({
          error: 'Could not find this location. Try a more specific name.',
        });
      }

      // Upsert into locations cache
      const locationId = await upsertLocation({
        name: resolvedLocation.name,
        category: resolvedLocation.category,
        lat: resolvedLocation.lat,
        lng: resolvedLocation.lng,
        city: resolvedLocation.city,
        country: resolvedLocation.country,
        google_place_id: resolvedLocation.placeId,
        photo_url: resolvedLocation.photoUrl,
        rating: resolvedLocation.rating,
        price_level: resolvedLocation.priceLevel,
      });

      // Save reel location record (user-added)
      await saveReelLocation({
        reel_id: reelId,
        raw_text: name,
        resolved_location_id: locationId,
      });

      return reply.status(201).send({
        location: {
          rawText: name,
          resolvedLocation,
        },
      });
    } catch (error) {
      app.log.error({ error, reelId, name }, 'Failed to add location');
      return reply.status(500).send({ error: sanitizeErrorMessage(error) });
    }
  });
}
