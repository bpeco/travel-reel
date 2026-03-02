/**
 * Test the full visual reel pipeline locally (no Supabase needed).
 *
 * Usage:
 *   npx tsx scripts/test-visual-pipeline.ts "https://www.instagram.com/reel/DEsEO0AIsCl/"
 *   npx tsx scripts/test-visual-pipeline.ts "https://www.instagram.com/p/DBTy1J0PbDI/"
 *   npx tsx scripts/test-visual-pipeline.ts "https://www.instagram.com/reel/DFcpo4AIuZC/" --skip-vision
 *   npx tsx scripts/test-visual-pipeline.ts "https://www.instagram.com/reel/..." --country Italy
 */

import 'dotenv/config';
import { downloadAudio, downloadVideo } from '../src/services/ytdlp.service';
import { transcribeAudio } from '../src/services/whisper.service';
import { classifyReel } from '../src/services/classification.service';
import { extractLocations } from '../src/services/location-extraction.service';
import { extractFrames, extractOverlayText } from '../src/services/vision.service';
import { geocodeLocation } from '../src/services/places.service';
import { getCountryBounds, isLocationInBounds } from '../src/utils/country-coordinates';

async function main() {
  const args = process.argv.slice(2);
  const url = args.find((a) => !a.startsWith('--'));

  if (!url) {
    console.error('Usage: npx tsx scripts/test-visual-pipeline.ts <url> [--skip-vision] [--skip-whisper] [--country <country>]');
    process.exit(1);
  }

  const skipVision = args.includes('--skip-vision');
  const skipWhisper = args.includes('--skip-whisper');
  const countryIdx = args.indexOf('--country');
  const country = countryIdx !== -1 ? args[countryIdx + 1] : undefined;

  console.log('=== Visual Reel Pipeline Test ===');
  console.log(`URL: ${url}`);
  console.log(`Flags: skipVision=${skipVision} skipWhisper=${skipWhisper} country=${country ?? 'auto'}`);
  console.log('');

  // Step 1: yt-dlp probe + download
  console.log('[Step 1] Downloading with yt-dlp...');
  const downloadResult = await downloadAudio(url);
  const { audioPath, subtitleTier, subtitleText, cleanup, description, title, contentType } = downloadResult;

  console.log(`  Content type: ${contentType}`);
  console.log(`  Subtitle tier: ${subtitleTier}`);
  console.log(`  Has audio: ${!!audioPath}`);
  console.log(`  Title: ${title || '(none)'}`);
  console.log(`  Description: ${description ? description.split(/\s+/).length + ' words' : '(none)'}`);
  if (description) {
    console.log(`  ---`);
    console.log(`  ${description.substring(0, 500)}${description.length > 500 ? '...' : ''}`);
    console.log(`  ---`);
  }
  if (subtitleText) {
    console.log(`  Subtitles: ${subtitleText.split(/\s+/).length} words`);
  }
  console.log('');

  try {
    const descriptionContext = [title, description].filter(Boolean).join('\n\n').trim() || undefined;

    let transcript: string;
    let subtitlesForContext: string | undefined;

    // Step 2: Build transcript based on content type
    if (contentType === 'carousel') {
      console.log('[Step 2] Carousel detected — using description as transcript');
      const strippedDesc = (descriptionContext || '').replace(/[\u{1F000}-\u{1FFFF}]|#\w+/gu, '').trim();
      const wordCount = strippedDesc.split(/\s+/).filter(Boolean).length;
      console.log(`  Description word count (stripped): ${wordCount}`);

      if (wordCount < 20) {
        console.log('  ❌ Description too short for carousel. Would fail in production.');
        return;
      }
      transcript = descriptionContext!;
    } else {
      // Video — try subtitles/whisper first
      switch (subtitleTier) {
        case 'manual':
          console.log('[Step 2] Tier 1 — manual subtitles');
          transcript = subtitleText!;
          break;
        case 'auto':
          console.log('[Step 2] Tier 2 — auto subtitles + Whisper');
          if (skipWhisper) {
            console.log('  (Whisper skipped)');
            transcript = subtitleText || '';
          } else {
            transcript = await transcribeAudio(audioPath!);
          }
          subtitlesForContext = subtitleText ?? undefined;
          break;
        case 'none':
        default:
          if (skipWhisper) {
            console.log('[Step 2] Tier 3 — Whisper (skipped)');
            transcript = '';
          } else {
            console.log('[Step 2] Tier 3 — Whisper transcription');
            transcript = await transcribeAudio(audioPath!);
          }
          break;
      }

      console.log(`  Whisper transcript: ${transcript ? transcript.split(/\s+/).length + ' words' : '(empty)'}`);
      if (transcript) {
        console.log(`  ---`);
        console.log(`  ${transcript.substring(0, 300)}${transcript.length > 300 ? '...' : ''}`);
        console.log(`  ---`);
      }

      // Tier 4: Music video fallback
      if (transcript.trim().split(/\s+/).length < 15 && subtitleTier === 'none') {
        console.log('');
        console.log('[Step 2b] Tier 4 — music video detected!');

        if (skipVision) {
          console.log('  (Vision skipped — using description only)');
          transcript = descriptionContext || '';
        } else {
          console.log('  Downloading video for frame extraction...');
          let overlayText = '';
          try {
            const videoResult = await downloadVideo(url);
            try {
              console.log('  Extracting frames...');
              const { framePaths, cleanup: frameCleanup } = await extractFrames(videoResult.videoPath);
              console.log(`  Frames extracted: ${framePaths.length}`);
              try {
                console.log('  Sending to GPT-4.1-mini vision...');
                overlayText = await extractOverlayText(framePaths);
                console.log(`  Overlay text: ${overlayText.split(/\s+/).length} words`);
                console.log('  --- Overlay Text ---');
                console.log(overlayText || '(empty)');
                console.log('  --- End ---');
              } finally {
                await frameCleanup();
              }
            } finally {
              await videoResult.cleanup();
            }
          } catch (error) {
            console.error(`  Vision failed: ${error instanceof Error ? error.message : 'Unknown'}`);
          }

          transcript = [descriptionContext, overlayText].filter(Boolean).join('\n\n').trim();
        }

        if (transcript.split(/\s+/).length < 10) {
          console.log('  ❌ Combined transcript too short. Would fail in production.');
          return;
        }
      }
    }

    console.log('');
    console.log(`[Final Transcript] ${transcript.split(/\s+/).length} words`);
    console.log('');

    // Step 3: Classification
    console.log('[Step 3] Classifying...');
    const classification = await classifyReel(transcript, subtitlesForContext, descriptionContext);
    console.log(`  Travel: ${classification.isTravelRelated}`);
    console.log(`  Type: ${classification.reelType}`);
    console.log(`  Days: ${classification.dayCount ?? 'N/A'}`);
    console.log(`  Country: ${classification.destinationCountry ?? 'N/A'}`);

    if (!classification.isTravelRelated) {
      console.log('\n  ❌ Not travel-related. Pipeline would stop here.');
      return;
    }
    console.log('');

    // Step 4: Extraction
    console.log(`[Step 4] Extracting locations (type: ${classification.reelType})...`);
    const extraction = await extractLocations(
      transcript,
      classification.reelType,
      country ?? classification.destinationCountry ?? undefined,
      classification.dayCount,
      subtitlesForContext,
      descriptionContext
    );

    console.log('');
    console.log('=== EXTRACTION RESULT ===');
    console.log(JSON.stringify(extraction, null, 2));

    // Step 5: Geocoding
    const skipGeocode = args.includes('--skip-geocode');
    const allLocations = extraction.locations ?? [];
    const allRecommendations = extraction.recommendations ?? [];
    const geocodeTargets = allLocations.length > 0 ? allLocations : allRecommendations;
    const geocodeCountry = country ?? classification.destinationCountry ?? undefined;
    const bounds = geocodeCountry ? getCountryBounds(geocodeCountry) : null;

    if (skipGeocode) {
      console.log('\n[Step 5] Geocoding (skipped)');
    } else if (geocodeTargets.length > 0) {
      console.log(`\n[Step 5] Geocoding ${geocodeTargets.length} locations (country bias: ${geocodeCountry ?? 'none'})...`);

      for (const loc of geocodeTargets) {
        let resolved = await geocodeLocation(loc.name, loc.category, geocodeCountry);

        // Bounds validation + retry
        if (resolved && bounds && !isLocationInBounds(resolved.lat, resolved.lng, bounds)) {
          console.log(`  ⚠ "${loc.name}" → ${resolved.name} is OUT OF BOUNDS, retrying with country...`);
          const retry = await geocodeLocation(`${loc.name} ${geocodeCountry}`, loc.category, geocodeCountry);
          if (retry && isLocationInBounds(retry.lat, retry.lng, bounds)) {
            resolved = retry;
          } else {
            resolved = null;
          }
        }

        if (resolved) {
          console.log(`  ✅ "${loc.name}" → ${resolved.name} (${resolved.city ?? '?'}, ${resolved.country ?? '?'}) [${resolved.lat.toFixed(4)}, ${resolved.lng.toFixed(4)}]`);
        } else {
          console.log(`  ❌ "${loc.name}" → NOT FOUND`);
        }
      }
    }

    // Summary
    console.log('');
    console.log('=== SUMMARY ===');
    console.log(`Content type: ${contentType}`);
    console.log(`Subtitle tier: ${subtitleTier}`);
    console.log(`Reel type: ${classification.reelType}`);

    if (allLocations.length) {
      console.log(`Locations (${allLocations.length}):`);
      allLocations.forEach((loc, i) => {
        console.log(`  ${i + 1}. ${loc.name} [${loc.category}]${loc.dayNumber ? ` (day ${loc.dayNumber})` : ''}`);
      });
    }
    if (allRecommendations.length) {
      console.log(`Recommendations (${allRecommendations.length}):`);
      allRecommendations.forEach((rec, i) => {
        console.log(`  ${i + 1}. ${rec.name} [${rec.category}]`);
      });
    }
    if (extraction.recommendedStartLocationName) {
      console.log(`Recommended start: ${extraction.recommendedStartLocationName}`);
    }
  } finally {
    await cleanup();
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
