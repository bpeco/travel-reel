import { FastifyInstance } from 'fastify';
import { authMiddleware } from '../middleware/auth';
import { ProcessReelRequestSchema } from '../types/api.types';
import { jobService } from '../services/job.service';
import {
  checkRejectedUrl,
  checkMonthlyLimit,
  validateTripOwnership,
  checkAIConsent,
  checkTripReelExists,
  findOrCreateReel,
  linkReelToTrip,
  updateReelStatus,
  updateReelType,
  updateRecommendedStart,
  incrementReelCount,
  cacheRejectedUrl,
  findCachedLocationByName,
  upsertLocation,
  saveReelLocation,
  findCompletedReelByUrl,
  getLocationsFromReel,
  getPlacesFromReel,
  getTripDestination,
} from '../services/supabase.service';
import { downloadAudio, downloadVideo, YtdlpError, SubtitleTier } from '../services/ytdlp.service';
import { transcribeAudio } from '../services/whisper.service';
import { classifyReel, ReelType } from '../services/classification.service';
import { extractLocations, ExtractedDestinationItem } from '../services/location-extraction.service';
import { geocodeLocation } from '../services/places.service';
import { extractFrames, extractOverlayText } from '../services/vision.service';
import { withRetry } from '../utils/retry';
import { sanitizeErrorMessage } from '../utils/error-sanitizer';
import { getCountryBounds, isLocationInBounds } from '../utils/country-coordinates';
import { ExtractedLocation, ExtractedDestination, DayGroup, ExtractedPlace } from '../types/job.types';

export async function processReelRoute(app: FastifyInstance): Promise<void> {
  app.post('/process-reel', {
    preHandler: authMiddleware,
    config: {
      rateLimit: {
        max: 5,
        timeWindow: '1 minute',
      },
    },
  }, async (request, reply) => {
    // Validate request body
    const parseResult = ProcessReelRequestSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { url, tripId } = parseResult.data;
    const userId = request.userId;

    // Check AI data sharing consent
    const hasConsent = await checkAIConsent(userId);
    if (!hasConsent) {
      return reply.status(403).send({
        error: 'CONSENT_REQUIRED',
      });
    }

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

    // Check if already linked before linking (for conditional increment)
    const alreadyLinked = await checkTripReelExists(existingReel.reel.id, tripId);
    await linkReelToTrip(existingReel.reel.id, tripId, userId);

    // Get full location data for response
    jobService.updateProgress(jobId, {
      step: 'Loading location data...',
      percent: 60,
      isReusing: true,
    });
    const locations = await getLocationsFromReel(existingReel.reel.id);

    // Only count toward monthly limit if this is a new reel+trip combination
    jobService.updateProgress(jobId, {
      step: 'Finalizing...',
      percent: 90,
      isReusing: true,
    });
    if (!alreadyLinked) {
      await incrementReelCount(userId);
    }

    // Build result based on reel type
    const reelType = (existingReel.reel.reel_type as ReelType) || 'single-day';

    if (reelType === 'recommendations' || reelType === 'destination-guide') {
      const places = await getPlacesFromReel(existingReel.reel.id);
      const result = {
        reelId: existingReel.reel.id,
        transcript: existingReel.reel.transcript || '',
        isTravelReel: true as const,
        reelType,
        places,
      };
      jobService.completeJob(jobId, result);
    } else {
      const result = buildJobResult(existingReel.reel.id, existingReel.reel.transcript || '', reelType, locations);
      jobService.completeJob(jobId, result);
    }
  } catch (error) {
    jobService.failJob(jobId, sanitizeErrorMessage(error));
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
    // Step 1: Find or create reel record and link to trip
    jobService.updateProgress(jobId, {
      step: 'Preparing...',
      percent: 5,
    });

    const reel = await findOrCreateReel(url);
    reelId = reel.id;
    const alreadyLinkedToTrip = await checkTripReelExists(reelId, tripId);
    await linkReelToTrip(reelId, tripId, userId);
    await updateReelStatus(reelId, 'processing');

    // Step 2: Download video (audio + subtitle probe)
    jobService.updateProgress(jobId, {
      step: 'Downloading video...',
      percent: 15,
    });

    const { audioPath, subtitleTier, subtitleText, cleanup, description, title, contentType } = await withRetry(
      () => downloadAudio(url),
      {
        maxAttempts: 3,
        baseDelayMs: 2000,
        shouldRetry: (error) =>
          !(error instanceof YtdlpError && error.errorType === 'auth_required'),
      }
    );

    try {
      // Build description context (combine title + description)
      const descriptionContext = [title, description].filter(Boolean).join('\n\n').trim() || undefined;

      console.log(`[Content] Type: ${contentType} | SubtitleTier: ${subtitleTier} | HasAudio: ${!!audioPath} | Description: ${descriptionContext ? descriptionContext.split(/\s+/).length + ' words' : 'none'}`);
      if (descriptionContext) {
        console.log(`[Description] ${descriptionContext.substring(0, 300)}${descriptionContext.length > 300 ? '...' : ''}`);
      }

      // Step 3: Transcribe (3/5-tier subtitle strategy)
      let transcript: string;
      let subtitlesForContext: string | undefined;

      // Tier 5: Carousel handling (no audio/video)
      if (contentType === 'carousel') {
        // Check if description has enough content
        const strippedDesc = (descriptionContext || '').replace(/[\u{1F000}-\u{1FFFF}]|#\w+/gu, '').trim();
        const descWordCount = strippedDesc.split(/\s+/).filter(Boolean).length;

        if (descWordCount < 20) {
          await cacheRejectedUrl(url, 'insufficient_description');
          await updateReelStatus(reelId, 'failed', {
            error_message: 'Insufficient description for carousel post',
          });
          jobService.failJob(
            jobId,
            "This post doesn't have enough information to extract places. Try sharing a reel where someone describes the locations, or a post with a detailed description."
          );
          return;
        }

        jobService.updateProgress(jobId, {
          step: 'Analyzing post description...',
          percent: 40,
        });
        transcript = descriptionContext!;
        console.log(`[Subtitles] Tier 5 — carousel, using description (${descWordCount} words)`);
      } else {
      // Video tiers (1-4)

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
          // No speech found: the auto-subs are all we have
          transcript = (audioPath ? await transcribeAudio(audioPath) : '') || (subtitleText ?? '');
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
          // No audio track: an empty transcript sends it to the vision fallback below
          transcript = audioPath ? await transcribeAudio(audioPath) : '';
          console.log(`[Subtitles] Tier 3 — no subs, Whisper only`);
          break;
      }

      // Tier 4: Music video fallback — if transcript is very short and no subtitles
      if (transcript.trim().split(/\s+/).length < 15 && subtitleTier === 'none') {
        console.log(`[Subtitles] Tier 4 — music video detected, triggering vision pipeline`);
        jobService.updateProgress(jobId, {
          step: 'Reading visual content...',
          percent: 45,
        });

        let overlayText = '';
        try {
          const videoResult = await downloadVideo(url);
          try {
            const { framePaths, cleanup: frameCleanup } = await extractFrames(videoResult.videoPath);
            try {
              overlayText = await extractOverlayText(framePaths);
              console.log(`[Vision] Extracted overlay text (${overlayText.split(/\s+/).length} words)`);
            } finally {
              await frameCleanup();
            }
          } finally {
            await videoResult.cleanup();
          }
        } catch (error) {
          console.warn(`[Vision] Failed to extract visual content: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }

        // Combine description + overlay text as transcript
        transcript = [descriptionContext, overlayText].filter(Boolean).join('\n\n').trim();

        if (transcript.split(/\s+/).length < 10) {
          await updateReelStatus(reelId, 'failed', {
            error_message: 'Insufficient visual content',
          });
          jobService.failJob(
            jobId,
            "We couldn't extract enough information from this reel. The video doesn't seem to contain readable text about locations."
          );
          return;
        }
      }
      } // end else (video tiers 1-4)

      console.log(`[Transcript] ${transcript}`);

      // Step 4a: Classify reel type
      jobService.updateProgress(jobId, {
        step: 'Classifying content...',
        percent: 55,
      });

      const classification = await classifyReel(transcript, subtitlesForContext, descriptionContext);

      console.log(`[Classification] Reel type: ${classification.reelType} | Travel: ${classification.isTravelRelated} | Days: ${classification.dayCount ?? 'N/A'} | Country: ${classification.destinationCountry ?? 'N/A'} | SubTier: ${subtitleTier}`);

      // If not travel-related, reject and cache
      if (!classification.isTravelRelated) {
        await cacheRejectedUrl(url, 'Not a travel reel');
        await updateReelStatus(reelId, 'failed', {
          transcript,
          is_travel_reel: false,
          error_message: 'Not a travel reel',
        });
        jobService.failJob(jobId, 'No identifiable places found. Try a reel that features specific restaurants, landmarks, or venues.');
        return;
      }

      const reelType = classification.reelType;
      await updateReelType(reelId, reelType);

      // Step 4b: Extract locations (type-aware)
      jobService.updateProgress(jobId, {
        step: 'Analyzing content...',
        percent: 60,
      });

      const tripDestination = await getTripDestination(tripId);
      const destination = tripDestination ?? classification.destinationCountry ?? null;
      console.log(`[Extraction Input] reelType=${reelType} | country="${destination ?? 'none'}" | dayCount=${classification.dayCount ?? 'N/A'} | subtitles=${subtitlesForContext ? subtitlesForContext.split(/\s+/).length + ' words' : 'none'}`);

      const extractionResult = await extractLocations(
        transcript,
        reelType,
        destination ?? undefined,
        classification.dayCount,
        subtitlesForContext,
        descriptionContext
      );

      console.log(`[Extraction Raw Result] ${JSON.stringify(extractionResult, null, 2)}`);

      // Handle places flow: recommendations, city-guide, and destination-guide
      if ((reelType === 'recommendations' || reelType === 'city-guide' || reelType === 'destination-guide') && (extractionResult.recommendations || extractionResult.destinations)) {
        // Build a unified list of places to process
        const placesToProcess = extractionResult.recommendations ??
          (extractionResult.destinations?.map(d => ({
            name: d.name,
            category: 'destination' as string,
            creatorTip: d.context,
          })) ?? []);

        console.log(`[Extraction] ${placesToProcess.length} places (${reelType}): ${placesToProcess.map((r) => r.name).join(', ')}`);

        // Geocode each place
        jobService.updateProgress(jobId, {
          step: 'Finding places...',
          percent: 75,
        });

        const extractedPlaces: ExtractedPlace[] = [];

        // Get country from extraction or trip destination
        const countryBias = extractionResult.country ?? destination ?? undefined;
        const recBounds = countryBias ? getCountryBounds(countryBias) : null;

        for (const recommendation of placesToProcess) {
          // Check cache first
          let resolvedLocation = await findCachedLocationByName(
            recommendation.name,
            countryBias
          );

          // If not cached, geocode
          if (!resolvedLocation) {
            resolvedLocation = await geocodeLocation(
              recommendation.name,
              recommendation.category,
              countryBias
            );

            // Post-geocode validation: check if result is within country bounds
            if (resolvedLocation && recBounds) {
              if (!isLocationInBounds(resolvedLocation.lat, resolvedLocation.lng, recBounds)) {
                // Retry with country name appended to query
                const retryResult = await geocodeLocation(
                  `${recommendation.name} ${countryBias}`,
                  recommendation.category,
                  countryBias
                );
                if (retryResult && isLocationInBounds(retryResult.lat, retryResult.lng, recBounds)) {
                  resolvedLocation = retryResult;
                } else {
                  // Still out of bounds — prefer no pin over wrong pin
                  resolvedLocation = null;
                }
              }
            }

            if (resolvedLocation) {
              await upsertLocation({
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
            }
          }

          console.log(`[Geocode] "${recommendation.name}" → ${resolvedLocation ? `${resolvedLocation.name} (${resolvedLocation.city}, ${resolvedLocation.country})` : 'NOT FOUND'}`);

          // Save to reel_locations table
          const locationId = resolvedLocation
            ? await upsertLocation({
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
              })
            : undefined;

          await saveReelLocation({
            reel_id: reelId,
            raw_text: recommendation.name,
            resolved_location_id: locationId,
            context: recommendation.creatorTip,
          });

          extractedPlaces.push({
            rawText: recommendation.name,
            category: recommendation.category,
            creatorTip: recommendation.creatorTip,
            resolvedLocation: resolvedLocation
              ? { ...resolvedLocation, locationId }
              : undefined,
          });
        }

        // Complete job with places result
        jobService.updateProgress(jobId, {
          step: 'Finalizing...',
          percent: 90,
        });

        await updateReelStatus(reelId, 'completed', {
          transcript,
          is_travel_reel: true,
        });

        if (!alreadyLinkedToTrip) {
          await incrementReelCount(userId);
        }

        const result = {
          reelId,
          transcript,
          isTravelReel: true as const,
          reelType,
          subtitleTier,
          places: extractedPlaces,
        };

        console.log(`[Job Complete] ${JSON.stringify(result, null, 2)}`);
        jobService.completeJob(jobId, result);
        return;
      }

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
              photo_url: resolvedLocation.photoUrl,
              rating: resolvedLocation.rating,
              price_level: resolvedLocation.priceLevel,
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
              photo_url: resolvedLocation.photoUrl,
              rating: resolvedLocation.rating,
              price_level: resolvedLocation.priceLevel,
            })
          : undefined;

        await saveReelLocation({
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
          resolvedLocation: resolvedLocation
            ? { ...resolvedLocation, locationId }
            : undefined,
        });

        if (destinationMeta) {
          extractedDestinations.push({
            rawText: location.name,
            suggestedDays: destinationMeta.suggestedDays,
            highlights: destinationMeta.highlights,
            context: destinationMeta.context,
            resolvedLocation: resolvedLocation
              ? { ...resolvedLocation, locationId }
              : undefined,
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

      // Only increment on successful completion if not already linked
      if (!alreadyLinkedToTrip) {
        await incrementReelCount(userId);
      }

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

      console.log(`[Job Complete] ${JSON.stringify(result, null, 2)}`);
      jobService.completeJob(jobId, result);
    } finally {
      await cleanup();
    }
  } catch (error) {
    const rawMessage =
      error instanceof Error ? error.message : 'Unknown processing error';

    // Update reel record with full error for debugging (server-side only)
    if (reelId) {
      await updateReelStatus(reelId, 'failed', {
        error_message: rawMessage,
      }).catch(() => {
        // Ignore secondary errors
      });
    }

    // Sanitize message before exposing to client via job polling
    jobService.failJob(jobId, sanitizeErrorMessage(error));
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
