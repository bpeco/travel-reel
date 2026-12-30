import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getEnv } from '../config/env';
import { authMiddleware } from '../middleware/auth';
import { checkAIConsent } from '../services/supabase.service';

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  sessionId: z.string().uuid().optional(),
  tripContext: z.object({
    tripId: z.string().uuid(),
    tripName: z.string().optional(),
    itineraryId: z.string().uuid().optional(),
    itineraryName: z.string().optional(),
    stopsContext: z.string().optional(),
    isCreationMode: z.boolean().optional(),
  }).optional(),
  confirmActions: z.object({
    confirmed: z.boolean(),
    actions: z.array(z.object({
      type: z.string(),
      description: z.string(),
      params: z.record(z.unknown()),
    })),
  }).optional(),
});

export async function chatRoute(app: FastifyInstance): Promise<void> {
  app.post('/chat', { preHandler: authMiddleware }, async (request, reply) => {
    try {
      const parseResult = ChatRequestSchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.status(400).send({
          error: 'Invalid request body',
          details: parseResult.error.flatten().fieldErrors,
        });
      }

      const validatedBody = parseResult.data;

      // Check AI data sharing consent
      const userId = request.userId;
      const hasConsent = await checkAIConsent(userId);
      if (!hasConsent) {
        return reply.status(403).send({
          error: 'CONSENT_REQUIRED',
        });
      }

      const scoutUrl = getEnv().SCOUT_API_URL;
      const proxyResponse = await fetch(`${scoutUrl}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': request.headers.authorization || '',
          'X-User-Id': request.userId,
          'X-Internal-Secret': getEnv().INTERNAL_API_SECRET,
        },
        body: JSON.stringify(validatedBody),
      });

      const proxyData = await proxyResponse.json();
      return reply.status(proxyResponse.status).send(proxyData);
    } catch (error) {
      app.log.error({ error }, 'Python Scout service unreachable');
      return reply.status(502).send({
        error: 'Chat service is temporarily unavailable. Please try again.',
      });
    }
  });
}
