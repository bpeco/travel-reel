import { FastifyInstance } from 'fastify';
import { getEnv } from '../config/env';
import { authMiddleware } from '../middleware/auth';
import { checkAIConsent } from '../services/supabase.service';

const PYTHON_SERVICE_URL = process.env.PYTHON_SERVICE_URL || 'http://localhost:3001';

export async function chatRoute(app: FastifyInstance): Promise<void> {
  app.post('/chat', { preHandler: authMiddleware }, async (request, reply) => {
    try {
      // Check AI data sharing consent
      const userId = request.userId;
      const hasConsent = await checkAIConsent(userId);
      if (!hasConsent) {
        return reply.status(403).send({
          error: 'CONSENT_REQUIRED',
        });
      }

      const proxyResponse = await fetch(`${PYTHON_SERVICE_URL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': request.headers.authorization || '',
          'X-User-Id': request.userId,
          'X-Internal-Secret': getEnv().INTERNAL_API_SECRET,
        },
        body: JSON.stringify(request.body),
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
