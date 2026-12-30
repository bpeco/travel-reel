import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { fetchPhotoUri } from '../services/places.service';
import { isValidPhotoLink } from '../utils/photo-link';

const PhotoRequestSchema = z.object({
  params: z.object({ '*': z.string() }),
  query: z.object({ s: z.string() }),
});

export async function photosRoute(app: FastifyInstance): Promise<void> {
  /**
   * GET /photos/places/:placeId/photos/:photoId?s=signature
   * No session: the app opens these links as plain images. The signature is what
   * stops others from spending photo requests on our account.
   */
  app.get(
    '/photos/*',
    // A places tab can ask for many photos at once
    { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = PhotoRequestSchema.safeParse({ params: request.params, query: request.query });
      if (!parsed.success || !isValidPhotoLink(parsed.data.params['*'], parsed.data.query.s)) {
        return reply.status(404).send({ error: 'Photo not found' });
      }

      try {
        const photoUri = await fetchPhotoUri(parsed.data.params['*']);
        if (!photoUri) return reply.status(404).send({ error: 'Photo not found' });
        return reply.header('Cache-Control', 'private, max-age=600').redirect(photoUri);
      } catch (error) {
        app.log.error({ error }, 'Failed to get photo from Google');
        return reply.status(502).send({ error: 'Photo not available' });
      }
    }
  );
}
