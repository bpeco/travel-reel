import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authMiddleware } from '../middleware/auth';
import { jobService } from '../services/job.service';
import { JobStatusResponse } from '../types/api.types';

const JobParamsSchema = z.object({
  id: z.string().uuid('Job ID must be a valid UUID'),
});

export async function jobRoute(app: FastifyInstance): Promise<void> {
  app.get('/job/:id', { preHandler: authMiddleware }, async (request, reply) => {
    const parseResult = JobParamsSchema.safeParse(request.params);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Invalid job ID',
      });
    }

    const job = jobService.getJob(parseResult.data.id);
    if (!job) {
      return reply.status(404).send({
        error: 'Job not found',
      });
    }

    const response: JobStatusResponse = {
      status: job.status,
    };

    if (job.progress) {
      response.progress = job.progress;
    }
    if (job.result) {
      response.result = job.result;
    }
    if (job.error) {
      response.error = job.error;
    }

    return reply.send(response);
  });
}
