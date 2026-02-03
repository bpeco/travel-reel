import { FastifyInstance } from 'fastify';
import { ProcessReelRequestSchema } from '../types/api.types';
import { jobService } from '../services/job.service';
import {
  checkRejectedUrl,
  checkMonthlyLimit,
  validateTripOwnership,
  createReel,
  updateReelStatus,
  incrementReelCount,
} from '../services/supabase.service';
import { downloadAudio } from '../services/ytdlp.service';
import { transcribeAudio } from '../services/whisper.service';
import { withRetry } from '../utils/retry';

export async function processReelRoute(app: FastifyInstance): Promise<void> {
  app.post('/process-reel', async (request, reply) => {
    // Validate request body
    const parseResult = ProcessReelRequestSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { url, tripId, userId } = parseResult.data;

    // Check rejected URL cache
    const rejected = await checkRejectedUrl(url);
    if (rejected.rejected) {
      return reply.status(422).send({
        error: 'This URL was previously rejected',
        reason: rejected.reason,
      });
    }

    // Validate trip ownership
    const ownsTrip = await validateTripOwnership(tripId, userId);
    if (!ownsTrip) {
      return reply.status(403).send({
        error: 'Trip not found or access denied',
      });
    }

    // Check monthly limit
    const limit = await checkMonthlyLimit(userId);
    if (!limit.allowed) {
      return reply.status(429).send({
        error: 'Monthly reel limit reached',
        used: limit.used,
        limit: limit.limit,
      });
    }

    // Create job and start processing
    const job = jobService.createJob();

    // Process asynchronously (don't await)
    processReel(job.id, url, tripId, userId).catch((error) => {
      app.log.error({ jobId: job.id, error }, 'Unhandled processing error');
    });

    return reply.status(202).send({ jobId: job.id });
  });
}

async function processReel(
  jobId: string,
  url: string,
  tripId: string,
  userId: string
): Promise<void> {
  let reelId: string | undefined;

  try {
    // Step 1: Create reel record
    jobService.updateProgress(jobId, {
      step: 'Preparing...',
      percent: 5,
    });

    const reel = await createReel(tripId, url);
    reelId = reel.id;
    await updateReelStatus(reelId, 'processing');

    // Step 2: Download video audio
    jobService.updateProgress(jobId, {
      step: 'Downloading video...',
      percent: 15,
    });

    const { audioPath, cleanup } = await withRetry(
      () => downloadAudio(url),
      { maxAttempts: 3, baseDelayMs: 2000 }
    );

    try {
      // Step 3: Transcribe audio
      jobService.updateProgress(jobId, {
        step: 'Transcribing audio...',
        percent: 50,
      });

      const transcript = await transcribeAudio(audioPath);

      // Step 4: Save transcript
      jobService.updateProgress(jobId, {
        step: 'Saving results...',
        percent: 90,
      });

      await updateReelStatus(reelId, 'completed', { transcript });
      await incrementReelCount(userId);

      // Complete job
      jobService.completeJob(jobId, {
        reelId,
        transcript,
      });
    } finally {
      await cleanup();
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown processing error';

    // Update reel record if it was created
    if (reelId) {
      await updateReelStatus(reelId, 'failed', {
        error_message: message,
      }).catch(() => {
        // Ignore secondary errors
      });
    }

    jobService.failJob(jobId, message);
  }
}
