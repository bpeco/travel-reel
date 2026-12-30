import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { processReelRoute } from './routes/process-reel';
import { jobRoute } from './routes/job';
import { locationsRoute } from './routes/locations';
import { itinerariesRoute } from './routes/itineraries';
import { chatRoute } from './routes/chat';
import { placesRoute } from './routes/places';
import { accountRoute } from './routes/account';
import { sanitizeErrorMessage } from './utils/error-sanitizer';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'test' ? 'silent' : 'info',
    },
    disableRequestLogging: true,
  });

  // CORS — disabled: mobile-only app, no browser clients
  await app.register(cors, {
    origin: false,
  });

  // Global rate limiting (per-user when authenticated, per-IP otherwise)
  if (process.env.NODE_ENV !== 'test') {
    await app.register(rateLimit, {
      max: 60,
      timeWindow: '1 minute',
      keyGenerator: (request) => request.userId || request.ip,
      errorResponseBuilder: () => ({
        statusCode: 429,
        error: 'Too Many Requests',
        message: 'Rate limit exceeded. Please try again later.',
      }),
    });
  }

  // Global error handler — prevents internal details from leaking
  app.setErrorHandler((error: Error & { statusCode?: number }, request, reply) => {
    const statusCode = error.statusCode ?? 500;

    // Let rate limiter responses pass through with their original format
    if (statusCode === 429) {
      reply.status(429).send({
        statusCode: 429,
        error: 'Too Many Requests',
        message: 'Rate limit exceeded. Please try again later.',
      });
      return;
    }

    app.log.error({ error, url: request.url, method: request.method }, 'Unhandled route error');
    const message = statusCode < 500
      ? error.message
      : sanitizeErrorMessage(error);
    reply.status(statusCode).send({ error: message });
  });

  // Health check
  app.get('/health', async () => {
    return { status: 'ok' };
  });

  // Routes
  await app.register(processReelRoute);
  await app.register(jobRoute);
  await app.register(locationsRoute);
  await app.register(itinerariesRoute);
  await app.register(chatRoute);
  await app.register(placesRoute);
  await app.register(accountRoute);

  return app;
}
