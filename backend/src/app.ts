import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { processReelRoute } from './routes/process-reel';
import { jobRoute } from './routes/job';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'test' ? 'silent' : 'info',
    },
  });

  // CORS
  await app.register(cors, {
    origin: true,
  });

  // Health check
  app.get('/health', async () => {
    return { status: 'ok' };
  });

  // Routes
  await app.register(processReelRoute);
  await app.register(jobRoute);

  return app;
}
