/**
 * Test classification + location extraction in isolation.
 *
 * Usage:
 *   npx tsx scripts/test-classify.ts "paste your transcript here"
 *   npx tsx scripts/test-classify.ts --file transcript.txt
 *   npx tsx scripts/test-classify.ts --file transcript.txt --classify-only
 *   npx tsx scripts/test-classify.ts --file transcript.txt --subs subtitles.txt
 *   npx tsx scripts/test-classify.ts --file transcript.txt --type single-day   (force reel type)
 */

import 'dotenv/config';
import { classifyReel, ReelType } from '../src/services/classification.service';
import { extractLocations, ExtractionResult } from '../src/services/location-extraction.service';

const VALID_TYPES: ReelType[] = ['single-day', 'multi-day', 'destination-guide', 'city-guide', 'recommendations'];

async function main() {
  const args = process.argv.slice(2);

  // Parse flags
  const classifyOnly = args.includes('--classify-only');
  const filteredArgs = args.filter((a) => a !== '--classify-only');

  // Parse --subs <file>
  let subtitleText: string | undefined;
  const subsIdx = filteredArgs.indexOf('--subs');
  if (subsIdx !== -1) {
    const fs = await import('fs');
    const subsFile = filteredArgs[subsIdx + 1];
    if (!subsFile) {
      console.error('Error: --subs requires a file path');
      process.exit(1);
    }
    subtitleText = fs.readFileSync(subsFile, 'utf-8');
    filteredArgs.splice(subsIdx, 2);
  }

  // Parse --type <reel-type>
  let forceType: ReelType | undefined;
  const typeIdx = filteredArgs.indexOf('--type');
  if (typeIdx !== -1) {
    const typeVal = filteredArgs[typeIdx + 1] as ReelType;
    if (!typeVal || !VALID_TYPES.includes(typeVal)) {
      console.error(`Error: --type must be one of: ${VALID_TYPES.join(', ')}`);
      process.exit(1);
    }
    forceType = typeVal;
    filteredArgs.splice(typeIdx, 2);
  }

  // Parse transcript source
  let transcript: string;

  if (filteredArgs[0] === '--file') {
    const fs = await import('fs');
    const filePath = filteredArgs[1];
    if (!filePath) {
      console.error('Error: --file requires a file path');
      process.exit(1);
    }
    transcript = fs.readFileSync(filePath, 'utf-8');
  } else if (filteredArgs.length > 0) {
    transcript = filteredArgs.join(' ');
  } else {
    console.error('Usage:');
    console.error('  npx tsx scripts/test-classify.ts "your transcript text"');
    console.error('  npx tsx scripts/test-classify.ts --file transcript.txt');
    console.error('  npx tsx scripts/test-classify.ts --file transcript.txt --classify-only');
    console.error('  npx tsx scripts/test-classify.ts --file transcript.txt --subs subtitles.txt');
    console.error('  npx tsx scripts/test-classify.ts --file transcript.txt --type single-day');
    console.error('');
    console.error('Flags:');
    console.error('  --classify-only   Only run classification, skip extraction');
    console.error('  --subs <file>     Provide subtitle text file for additional context');
    console.error('  --type <type>     Force reel type (skip classification)');
    console.error(`                    Types: ${VALID_TYPES.join(', ')}`);
    process.exit(1);
  }

  console.log('=== Transcript ===');
  console.log(transcript.slice(0, 200) + (transcript.length > 200 ? '...' : ''));
  console.log(`Word count: ${transcript.split(/\s+/).length}`);
  if (subtitleText) {
    console.log(`Subtitles: ${subtitleText.split(/\s+/).length} words`);
  }
  console.log('');

  // Step 1: Classification
  let reelType: ReelType;
  let destinationCountry: string | undefined;
  let dayCount: number | undefined;

  if (forceType) {
    console.log(`[Step 1] Skipping classification (forced type: ${forceType})`);
    reelType = forceType;
  } else {
    console.log('[Step 1] Classifying...');
    const classification = await classifyReel(transcript, subtitleText);
    console.log(JSON.stringify(classification, null, 2));

    if (!classification.isTravelRelated) {
      console.log('\nNot travel-related. Stopping here.');
      return;
    }

    reelType = classification.reelType;
    destinationCountry = classification.destinationCountry;
    dayCount = classification.dayCount;
  }

  if (classifyOnly) {
    console.log('\n--classify-only flag set. Stopping here.');
    return;
  }

  // Step 2: Extraction
  console.log(`\n[Step 2] Extracting (type: ${reelType})...`);
  const extraction = await extractLocations(
    transcript,
    reelType,
    destinationCountry,
    dayCount,
    subtitleText
  );

  // Pretty-print based on reel type
  printExtractionResult(reelType, extraction);
}

function printExtractionResult(reelType: ReelType, extraction: ExtractionResult): void {
  console.log(`\nisTravelRelated: ${extraction.isTravelRelated}`);

  if (!extraction.isTravelRelated) {
    console.log('Extraction says not travel-related. Stopping.');
    return;
  }

  switch (reelType) {
    case 'single-day':
      printSingleDay(extraction);
      break;
    case 'multi-day':
      printMultiDay(extraction);
      break;
    case 'destination-guide':
      printDestinationGuide(extraction);
      break;
    case 'city-guide':
      printCityGuide(extraction);
      break;
    case 'recommendations':
      printRecommendations(extraction);
      break;
  }

  // Always dump full JSON at the end
  console.log('\n=== Raw JSON ===');
  console.log(JSON.stringify(extraction, null, 2));
}

function printSingleDay(extraction: ExtractionResult): void {
  console.log(`\n=== Single-Day Itinerary (${extraction.locations.length} locations) ===`);
  if (extraction.recommendedStartLocationName) {
    console.log(`Recommended start: ${extraction.recommendedStartLocationName}`);
  }
  console.log('');
  extraction.locations.forEach((loc, i) => {
    console.log(`  ${i + 1}. ${loc.name} [${loc.category}]`);
    if (loc.context) {
      console.log(`     "${loc.context}"`);
    }
  });
}

function printMultiDay(extraction: ExtractionResult): void {
  // Group by day
  const byDay = new Map<number, typeof extraction.locations>();
  for (const loc of extraction.locations) {
    const day = loc.dayNumber ?? 1;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day)!.push(loc);
  }

  const days = [...byDay.keys()].sort((a, b) => a - b);
  console.log(`\n=== Multi-Day Itinerary (${extraction.locations.length} locations, ${days.length} days) ===`);
  if (extraction.recommendedStartLocationName) {
    console.log(`Recommended start (day 1): ${extraction.recommendedStartLocationName}`);
  }

  for (const day of days) {
    const locs = byDay.get(day)!;
    console.log(`\n  --- Day ${day} (${locs.length} stops) ---`);
    locs.forEach((loc, i) => {
      console.log(`    ${i + 1}. ${loc.name} [${loc.category}]`);
      if (loc.context) {
        console.log(`       "${loc.context}"`);
      }
    });
  }
}

function printDestinationGuide(extraction: ExtractionResult): void {
  const destinations = extraction.destinations ?? [];
  console.log(`\n=== Destination Guide (${destinations.length} destinations) ===`);
  console.log('');
  destinations.forEach((dest, i) => {
    console.log(`  ${i + 1}. ${dest.name} (${dest.country})`);
    console.log(`     Suggested days: ${dest.suggestedDays}`);
    if (dest.highlights.length > 0) {
      console.log(`     Highlights: ${dest.highlights.join(', ')}`);
    }
    if (dest.context) {
      console.log(`     "${dest.context}"`);
    }
    console.log('');
  });

  if (extraction.locations.length > 0) {
    console.log(`  (Also mapped to ${extraction.locations.length} geocodable locations)`);
  }
}

function printCityGuide(extraction: ExtractionResult): void {
  const recs = extraction.recommendations ?? [];
  console.log(`\n=== City Guide (${recs.length} places) ===`);
  if (extraction.city || extraction.country) {
    console.log(`City: ${[extraction.city, extraction.country].filter(Boolean).join(', ')}`);
  }
  console.log('');
  recs.forEach((rec, i) => {
    console.log(`  ${i + 1}. ${rec.name} [${rec.category}]`);
    if (rec.creatorTip) {
      console.log(`     "${rec.creatorTip}"`);
    }
  });

  if (extraction.locations.length > 0) {
    console.log(`\n  (Also mapped to ${extraction.locations.length} geocodable locations)`);
  }
}

function printRecommendations(extraction: ExtractionResult): void {
  const recs = extraction.recommendations ?? [];
  console.log(`\n=== Recommendations (${recs.length} places) ===`);
  if (extraction.city || extraction.country) {
    console.log(`Location: ${[extraction.city, extraction.country].filter(Boolean).join(', ')}`);
  }
  console.log('');
  recs.forEach((rec, i) => {
    console.log(`  ${i + 1}. ${rec.name} [${rec.category}]`);
    if (rec.creatorTip) {
      console.log(`     "${rec.creatorTip}"`);
    }
  });

  if (extraction.locations.length > 0) {
    console.log(`\n  (Also mapped to ${extraction.locations.length} geocodable locations)`);
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
