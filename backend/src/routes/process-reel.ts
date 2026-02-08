import { FastifyInstance } from 'fastify';
import { ProcessReelRequestSchema } from '../types/api.types';
import { jobService } from '../services/job.service';
import {
  checkRejectedUrl,
  checkMonthlyLimit,
  validateTripOwnership,
  checkReelExistsInTrip,
  createReel,
  updateReelStatus,
  incrementReelCount,
  cacheRejectedUrl,
  findCachedLocationByName,
  upsertLocation,
  saveLocationExtraction,
  findCompletedReelByUrl,
  copyLocationExtractions,
  getLocationsFromExtractions,
  getTripDestination,
} from '../services/supabase.service';
import { downloadAudio } from '../services/ytdlp.service';
import { transcribeAudio } from '../services/whisper.service';
import { extractLocations } from '../services/location-extraction.service';
import { geocodeLocation } from '../services/places.service';
import { withRetry } from '../utils/retry';
import { ExtractedLocation } from '../types/job.types';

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

    // Check if this URL is already in this trip
    const existsInTrip = await checkReelExistsInTrip(url, tripId);
    if (existsInTrip) {
      return reply.status(409).send({
        error: 'This reel is already in your trip',
      });
    }

    // Check if URL was already processed successfully (deduplication)
    const existingReel = await findCompletedReelByUrl(url);
    if (existingReel) {
      // Reuse existing data instead of re-processing
      const job = jobService.createJob();

      reuseExistingReel(job.id, url, tripId, userId, existingReel).catch((error) => {
        app.log.error({ jobId: job.id, error }, 'Unhandled reuse error');
      });

      return reply.status(202).send({ jobId: job.id });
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

async function reuseExistingReel(
  jobId: string,
  url: string,
  tripId: string,
  userId: string,
  existingReel: {
    reel: {
      id: string;
      transcript: string | null;
    };
    locationExtractions: Array<{
      raw_text: string;
      resolved_location_id: string | null;
    }>;
  }
): Promise<void> {
  try {
    jobService.updateProgress(jobId, {
      step: 'Reusing existing data...',
      percent: 30,
      isReusing: true,
    });

    // Create new reel record for this trip
    const newReel = await createReel(tripId, url);

    // Mark as completed with existing data
    await updateReelStatus(newReel.id, 'completed', {
      transcript: existingReel.reel.transcript || undefined,
      is_travel_reel: true,
    });

    // Copy location extractions
    jobService.updateProgress(jobId, {
      step: 'Copying location data...',
      percent: 60,
      isReusing: true,
    });
    await copyLocationExtractions(existingReel.reel.id, newReel.id);

    // Get full location data for response
    jobService.updateProgress(jobId, {
      step: 'Finalizing...',
      percent: 90,
      isReusing: true,
    });
    const locations = await getLocationsFromExtractions(newReel.id);

    // Increment user's reel count (this still counts toward their limit)
    await incrementReelCount(userId);

    jobService.completeJob(jobId, {
      reelId: newReel.id,
      transcript: existingReel.reel.transcript || '',
      isTravelReel: true,
      locations,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown error reusing reel';
    jobService.failJob(jobId, message);
  }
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

      // Step 4: Analyze content with OpenAI
      jobService.updateProgress(jobId, {
        step: 'Analyzing content...',
        percent: 60,
      });

      const destination = await getTripDestination(tripId);
      const extractionResult = await extractLocations(transcript, destination ?? undefined);

      // If not travel-related, reject and cache
      if (!extractionResult.isTravelRelated) {
        await cacheRejectedUrl(url, 'Not a travel reel');
        await updateReelStatus(reelId, 'failed', {
          transcript,
          is_travel_reel: false,
          error_message: 'Not a travel reel',
        });
        jobService.failJob(jobId, 'This reel does not contain travel content');
        return;
      }

      // Step 5: Geocode locations
      jobService.updateProgress(jobId, {
        step: 'Finding locations...',
        percent: 75,
      });

      const extractedLocations: ExtractedLocation[] = [];

      for (const location of extractionResult.locations) {
        // Check cache first (with country bias if available)
        let resolvedLocation = await findCachedLocationByName(
          location.name,
          destination ?? undefined
        );

        // If not cached, geocode with country bias
        if (!resolvedLocation) {
          resolvedLocation = await geocodeLocation(
            location.name,
            location.category,
            destination ?? undefined
          );

          // Post-geocode validation: if country doesn't match destination, retry with country in query
          if (
            resolvedLocation &&
            destination &&
            resolvedLocation.country &&
            resolvedLocation.country.toLowerCase() !== destination.toLowerCase()
          ) {
            const retryResult = await geocodeLocation(
              `${location.name} ${destination}`,
              location.category,
              destination
            );
            if (retryResult) {
              resolvedLocation = retryResult;
            }
          }

          // If geocoded successfully, cache it
          if (resolvedLocation) {
            await upsertLocation({
              name: resolvedLocation.name,
              category: resolvedLocation.category,
              lat: resolvedLocation.lat,
              lng: resolvedLocation.lng,
              city: resolvedLocation.city,
              country: resolvedLocation.country,
              google_place_id: resolvedLocation.placeId,
            });
          }
        }

        // Save extraction audit record
        const locationId = resolvedLocation
          ? await upsertLocation({
              name: resolvedLocation.name,
              category: resolvedLocation.category,
              lat: resolvedLocation.lat,
              lng: resolvedLocation.lng,
              city: resolvedLocation.city,
              country: resolvedLocation.country,
              google_place_id: resolvedLocation.placeId,
            })
          : undefined;

        await saveLocationExtraction({
          reel_id: reelId,
          raw_text: location.name,
          resolved_location_id: locationId,
          context: location.context,
        });

        // Add to results
        extractedLocations.push({
          rawText: location.name,
          resolvedLocation: resolvedLocation || undefined,
        });
      }

      // Step 6: Save results and complete
      jobService.updateProgress(jobId, {
        step: 'Finalizing...',
        percent: 90,
      });

      await updateReelStatus(reelId, 'completed', {
        transcript,
        is_travel_reel: true,
      });

      // Only increment on successful completion
      await incrementReelCount(userId);

      // Complete job
      jobService.completeJob(jobId, {
        reelId,
        transcript,
        isTravelReel: true,
        locations: extractedLocations,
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
