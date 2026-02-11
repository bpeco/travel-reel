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
  updateReelType,
  updateRecommendedStart,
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
import { downloadAudio, SubtitleTier } from '../services/ytdlp.service';
import { transcribeAudio } from '../services/whisper.service';
import { classifyReel, ReelType } from '../services/classification.service';
import { extractLocations, ExtractedDestinationItem } from '../services/location-extraction.service';
import { geocodeLocation } from '../services/places.service';
import { withRetry } from '../utils/retry';
import { getCountryBounds, isLocationInBounds } from '../utils/country-coordinates';
import { ExtractedLocation, ExtractedDestination, DayGroup } from '../types/job.types';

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
      reel_type?: string;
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

    // Copy reel_type from existing reel
    const reelType = (existingReel.reel.reel_type as ReelType) || 'single-day';
    await updateReelType(newReel.id, reelType);

    // Mark as completed with existing data
    await updateReelStatus(newReel.id, 'completed', {
      transcript: existingReel.reel.transcript || undefined,
      is_travel_reel: true,
    });

    // Copy location extractions (including new columns)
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

    // Build result based on reel type
    const result = buildJobResult(newReel.id, existingReel.reel.transcript || '', reelType, locations);

    jobService.completeJob(jobId, result);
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

    // Step 2: Download video (audio + subtitle probe)
    jobService.updateProgress(jobId, {
      step: 'Downloading video...',
      percent: 15,
    });

    const { audioPath, subtitleTier, subtitleText, cleanup } = await withRetry(
      () => downloadAudio(url),
      { maxAttempts: 3, baseDelayMs: 2000 }
    );

    try {
      // Step 3: Transcribe (3-tier subtitle strategy)
      let transcript: string;
      let subtitlesForContext: string | undefined;

      switch (subtitleTier) {
        case 'manual':
          // Tier 1: Use subtitle text as transcript, skip Whisper
          jobService.updateProgress(jobId, {
            step: 'Using video subtitles...',
            percent: 50,
          });
          transcript = subtitleText!;
          console.log(`[Subtitles] Tier 1 — manual subs (${subtitleText!.split(/\s+/).length} words), skipping Whisper`);
          break;

        case 'auto':
          // Tier 2: Whisper for transcript, auto-subs as supplementary context
          jobService.updateProgress(jobId, {
            step: 'Transcribing audio...',
            percent: 50,
          });
          transcript = await transcribeAudio(audioPath!);
          subtitlesForContext = subtitleText ?? undefined;
          console.log(`[Subtitles] Tier 2 — auto-subs (${subtitleText ? subtitleText.split(/\s+/).length : 0} words), combining with Whisper`);
          break;

        case 'none':
        default:
          // Tier 3: Whisper only (original flow)
          jobService.updateProgress(jobId, {
            step: 'Transcribing audio...',
            percent: 50,
          });
          transcript = await transcribeAudio(audioPath!);
          console.log(`[Subtitles] Tier 3 — no subs, Whisper only`);
          break;
      }

      console.log(`[Transcript] ${transcript}`);

      // Step 4a: Classify reel type
      jobService.updateProgress(jobId, {
        step: 'Classifying content...',
        percent: 55,
      });

      const classification = await classifyReel(transcript, subtitlesForContext);

      console.log(`[Classification] Reel type: ${classification.reelType} | Travel: ${classification.isTravelRelated} | Days: ${classification.dayCount ?? 'N/A'} | Country: ${classification.destinationCountry ?? 'N/A'} | SubTier: ${subtitleTier}`);

      // If not travel-related, reject and cache
      if (!classification.isTravelRelated) {
        await cacheRejectedUrl(url, 'Not a travel reel');
        await updateReelStatus(reelId, 'failed', {
          transcript,
          is_travel_reel: false,
          error_message: 'Not a travel reel',
        });
        jobService.failJob(jobId, 'This reel does not contain travel content');
        return;
      }

      const reelType = classification.reelType;
      await updateReelType(reelId, reelType);

      // Step 4b: Extract locations (type-aware)
      jobService.updateProgress(jobId, {
        step: 'Analyzing content...',
        percent: 60,
      });

      const destination = await getTripDestination(tripId);
      const extractionResult = await extractLocations(
        transcript,
        reelType,
        destination ?? undefined,
        classification.dayCount,
        subtitlesForContext
      );

      console.log(`[Extraction] ${extractionResult.locations.length} locations: ${extractionResult.locations.map((l) => l.name).join(', ')}`);

      // Save recommended start location if provided (for single-day reels)
      if (extractionResult.recommendedStartLocationName) {
        console.log(`[Extraction] Recommended start: ${extractionResult.recommendedStartLocationName}`);
        // We'll save this after geocoding to ensure the name matches a resolved location
      }

      // Step 5: Geocode locations
      jobService.updateProgress(jobId, {
        step: 'Finding locations...',
        percent: 75,
      });

      const extractedLocations: ExtractedLocation[] = [];
      const extractedDestinations: ExtractedDestination[] = [];

      // Only validate against bounds when destination is a recognized country
      const destinationBounds = destination ? getCountryBounds(destination) : null;

      for (let i = 0; i < extractionResult.locations.length; i++) {
        const location = extractionResult.locations[i];
        const destinationMeta = extractionResult.destinations?.[i];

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

          // Post-geocode validation: check if result is within country bounds
          if (resolvedLocation && destinationBounds) {
            if (!isLocationInBounds(resolvedLocation.lat, resolvedLocation.lng, destinationBounds)) {
              // Retry with country name appended to query
              const retryResult = await geocodeLocation(
                `${location.name} ${destination}`,
                location.category,
                destination ?? undefined
              );
              if (retryResult && isLocationInBounds(retryResult.lat, retryResult.lng, destinationBounds)) {
                resolvedLocation = retryResult;
              } else {
                // Still out of bounds after retry — prefer no pin over wrong pin
                resolvedLocation = null;
              }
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

        console.log(`[Geocode] "${location.name}" → ${resolvedLocation ? `${resolvedLocation.name} (${resolvedLocation.city}, ${resolvedLocation.country})` : 'NOT FOUND'}`);

        // Save extraction audit record (with new columns)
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
          day_number: location.dayNumber,
          suggested_days: destinationMeta?.suggestedDays,
          highlights: destinationMeta?.highlights,
        });

        // Add to results
        extractedLocations.push({
          rawText: location.name,
          dayNumber: location.dayNumber,
          resolvedLocation: resolvedLocation || undefined,
        });

        if (destinationMeta) {
          extractedDestinations.push({
            rawText: location.name,
            suggestedDays: destinationMeta.suggestedDays,
            highlights: destinationMeta.highlights,
            context: destinationMeta.context,
            resolvedLocation: resolvedLocation || undefined,
          });
        }
      }

      // Step 6: Save results and complete
      jobService.updateProgress(jobId, {
        step: 'Finalizing...',
        percent: 90,
      });

      // Save recommended start location if it was extracted and successfully geocoded
      if (extractionResult.recommendedStartLocationName) {
        const matchedLocation = extractedLocations.find(
          (loc) => loc.rawText === extractionResult.recommendedStartLocationName && loc.resolvedLocation
        );
        if (matchedLocation?.resolvedLocation) {
          await updateRecommendedStart(reelId, matchedLocation.resolvedLocation.name);
          console.log(`[Recommended Start] Saved: ${matchedLocation.resolvedLocation.name}`);
        } else {
          console.log(`[Recommended Start] Not saved - no matching geocoded location found for "${extractionResult.recommendedStartLocationName}"`);
        }
      }

      await updateReelStatus(reelId, 'completed', {
        transcript,
        is_travel_reel: true,
      });

      // Only increment on successful completion
      await incrementReelCount(userId);

      // Build result based on reel type
      const result = buildJobResult(
        reelId,
        transcript,
        reelType,
        extractedLocations,
        extractedDestinations.length > 0 ? extractedDestinations : undefined,
        subtitleTier,
        extractionResult.recommendedStartLocationName
      );

      jobService.completeJob(jobId, result);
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

/**
 * Build the job result based on reel type.
 * For multi-day, groups locations by dayNumber into dayGroups.
 */
function buildJobResult(
  reelId: string,
  transcript: string,
  reelType: ReelType,
  locations: ExtractedLocation[],
  destinations?: ExtractedDestination[],
  subtitleTier?: SubtitleTier,
  recommendedStartLocationName?: string
): {
  reelId: string;
  transcript: string;
  isTravelReel: boolean;
  reelType: ReelType;
  subtitleTier?: SubtitleTier;
  locations?: ExtractedLocation[];
  dayGroups?: DayGroup[];
  destinations?: ExtractedDestination[];
  recommendedStartLocationName?: string;
} {
  const base = {
    reelId,
    transcript,
    isTravelReel: true as const,
    reelType,
    subtitleTier,
    recommendedStartLocationName,
  };

  if (reelType === 'multi-day') {
    // Group locations by dayNumber
    const dayMap = new Map<number, ExtractedLocation[]>();
    for (const loc of locations) {
      const day = loc.dayNumber ?? 1;
      if (!dayMap.has(day)) {
        dayMap.set(day, []);
      }
      dayMap.get(day)!.push(loc);
    }

    const dayGroups: DayGroup[] = Array.from(dayMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([dayNumber, locs]) => ({ dayNumber, locations: locs }));

    return { ...base, locations, dayGroups };
  }

  if (reelType === 'destination-guide') {
    return { ...base, locations, destinations };
  }

  // single-day: same as before
  return { ...base, locations };
}
