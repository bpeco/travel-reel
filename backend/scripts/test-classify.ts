/**
 * Test classification + location extraction in isolation.
 *
 * Usage:
 *   npx tsx scripts/test-classify.ts "paste your transcript here"
 *   npx tsx scripts/test-classify.ts --file transcript.txt
 *   npx tsx scripts/test-classify.ts --file transcript.txt --classify-only
 */

import 'dotenv/config';
import { classifyReel } from '../src/services/classification.service';
import { extractLocations } from '../src/services/location-extraction.service';

async function main() {
  const args = process.argv.slice(2);
  const classifyOnly = args.includes('--classify-only');
  const filteredArgs = args.filter((a) => a !== '--classify-only');

  let transcript: string;

  if (filteredArgs[0] === '--file') {
    const fs = await import('fs');
    transcript = fs.readFileSync(filteredArgs[1], 'utf-8');
  } else if (filteredArgs.length > 0) {
    transcript = filteredArgs.join(' ');
  } else {
    console.error('Usage:');
    console.error('  npx tsx scripts/test-classify.ts "your transcript text"');
    console.error('  npx tsx scripts/test-classify.ts --file transcript.txt');
    console.error('  npx tsx scripts/test-classify.ts --file transcript.txt --classify-only');
    process.exit(1);
  }

  console.log('--- Transcript (first 200 chars) ---');
  console.log(transcript.slice(0, 200) + (transcript.length > 200 ? '...' : ''));
  console.log(`\n--- Word count: ${transcript.split(/\s+/).length} ---\n`);

  // Step 1: Classification
  console.log('[Step 1] Classifying...');
  const classification = await classifyReel(transcript);
  console.log(JSON.stringify(classification, null, 2));

  if (!classification.isTravelRelated) {
    console.log('\nNot travel-related. Stopping here.');
    return;
  }

  if (classifyOnly) {
    console.log('\n--classify-only flag set. Stopping here.');
    return;
  }

  // Step 2: Location extraction
  console.log(`\n[Step 2] Extracting locations (type: ${classification.reelType})...`);
  const extraction = await extractLocations(
    transcript,
    classification.reelType,
    classification.destinationCountry,
    classification.dayCount
  );

  console.log(JSON.stringify(extraction, null, 2));
  console.log(`\n--- Total locations: ${extraction.locations.length} ---`);
  if (extraction.destinations) {
    console.log(`--- Total destinations: ${extraction.destinations.length} ---`);
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
