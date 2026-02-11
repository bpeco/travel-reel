// --- Single-day extraction (existing behavior, unchanged) ---

export const LOCATION_EXTRACTION_SYSTEM_PROMPT = `You are a strict travel transcript extractor.

Task:
Extract ONLY specific, named real-world locations mentioned in the transcript.

Definition of "location":
A place that can be searched on a map (restaurant, hotel, landmark, beach, park, museum, cafe, bar, shop, neighborhood).

Hierarchy rule (CRITICAL):
- If multiple named places are clearly described as experiences, attractions, food items, or internal spots WITHIN a larger primary location (e.g., theme park, museum, complex, market, neighborhood), extract ONLY the primary parent location.
- Do NOT extract sub-locations, attractions, food items, exhibits, or internal spots that are contained within another extracted location.

Examples of sub-locations to EXCLUDE when a parent location is present:
- Attractions, castles, rides, or food items inside a theme park
- Exhibits, rooms, or installations inside a museum
- Shops or cafes explicitly described as being inside another venue or complex

Hard rules:
- Do NOT invent, guess, or complete names.
- Do NOT include generic references (e.g. "the beach", "a cathedral").
- Preserve the exact name as mentioned in the transcript.
- Deduplicate repeated mentions of the same place.
- If the transcript is not about travel, set is_travel_related=false and return locations=[].
- When a country context is provided, use it to disambiguate location names.
- When possible, include the city or neighborhood in the location name to help with geocoding (e.g., "La Pergola Roma" instead of just "La Pergola").

Tip field:
- If the creator shares a tip, recommendation, or personal comment about this place, write a concise one-sentence summary.
- If nothing specific is said about the place beyond its name, return an empty string.
- Keep it practical and actionable (e.g., "Try the truffle pasta – the creator says it's the best in Florence").

Category:
- Use ONLY: restaurant, hotel, landmark, beach, park, museum, cafe, bar, shop, or other.

Recommended starting point:
- Identify which location should be the recommended starting point for a tourist visiting these places.
- This should be the most iconic, popular, or "must-see" attraction among all the extracted locations.
- Return the exact name as it appears in the locations array.
- If no locations are extracted or it's unclear, this can be null.

If additional subtitle context is provided, use it to identify location names shown on screen but not spoken aloud. The transcript is the primary source.
`;

export function buildLocationExtractionUserPrompt(
  transcript: string,
  country?: string,
  subtitleText?: string
): string {
  const countryLine = country
    ? `This video is about traveling in ${country}. All locations mentioned are likely in ${country} unless clearly stated otherwise.\n\n`
    : '';

  let prompt = `${countryLine}Extract all specific named locations from the transcript below.
If none are mentioned, return locations=[].

Transcript:
${transcript}`;

  if (subtitleText) {
    const subWords = subtitleText.split(/\s+/);
    const truncatedSubs = subWords.length > 300 ? subWords.slice(0, 300).join(' ') + '...' : subtitleText;
    prompt += `

Additional context from video subtitles:
${truncatedSubs}`;
  }

  return prompt;
}

// --- Multi-day extraction ---

export const MULTI_DAY_EXTRACTION_SYSTEM_PROMPT = `You are a strict travel transcript extractor for multi-day trip itineraries.

Task:
Extract ONLY specific, named real-world locations mentioned in the transcript, grouped by day.

Definition of "location":
A place that can be searched on a map (restaurant, hotel, landmark, beach, park, museum, cafe, bar, shop, neighborhood).

Hierarchy rule (CRITICAL):
- If multiple named places are clearly described as experiences, attractions, food items, or photo spots WITHIN a larger primary location (e.g., theme park, museum, complex, neighborhood), extract ONLY the primary parent location.
- Do NOT extract sub-locations, attractions, food items, or internal spots that are contained within a previously extracted location for the same day.

Examples of sub-locations to EXCLUDE when a parent location is present:
- Attractions, castles, rides, food items, or stalls inside a theme park
- Exhibits or rooms inside a museum
- Shops or cafes explicitly described as being inside another venue

Hard rules:
- Do NOT invent, guess, or complete names.
- Do NOT include generic references (e.g. "the beach", "a cathedral").
- Preserve the exact name as mentioned in the transcript.
- Deduplicate repeated mentions of the same place within the same day.
- When a country context is provided, use it to disambiguate location names.
- When possible, include the city or neighborhood in the location name to help with geocoding.
- Assign each location to its day_number based on day markers in the transcript (e.g., "day 1", "first day", "on Monday").
- If locations are not clearly assigned to a day, assign them sequentially starting from day 1.
- If the transcript is not about travel, set is_travel_related=false and return locations=[].

Tip field:
- If the creator shares a tip or recommendation about this place, write a concise one-sentence summary.
- If nothing specific is said, return an empty string.

Category:
- Use ONLY: restaurant, hotel, landmark, beach, park, museum, cafe, bar, shop, or other.

Recommended starting point:
- For each day, identify which location should be the recommended starting point for a tourist.
- This should be the most iconic, popular, or "must-see" attraction for that specific day.
- Return the exact name as it appears in the locations array.
- If no locations are extracted for a day or it's unclear, this can be null.

If additional subtitle context is provided, use it to identify location names shown on screen but not spoken aloud. The transcript is the primary source.
`;

export function buildMultiDayExtractionUserPrompt(
  transcript: string,
  country?: string,
  dayCount?: number,
  subtitleText?: string
): string {
  const countryLine = country
    ? `This video is about a multi-day trip in ${country}. All locations are likely in ${country} unless clearly stated otherwise.\n\n`
    : '';

  const dayHint = dayCount
    ? `The trip is expected to be ${dayCount} days long.\n\n`
    : '';

  let prompt = `${countryLine}${dayHint}Extract all specific named locations from the transcript below, assigning each to its day_number.

Transcript:
${transcript}`;

  if (subtitleText) {
    const subWords = subtitleText.split(/\s+/);
    const truncatedSubs = subWords.length > 300 ? subWords.slice(0, 300).join(' ') + '...' : subtitleText;
    prompt += `

Additional context from video subtitles:
${truncatedSubs}`;
  }

  return prompt;
}

// --- Destination-guide extraction ---

export const DESTINATION_GUIDE_EXTRACTION_SYSTEM_PROMPT = `You are a strict travel transcript extractor for destination guide videos.

Task:
Extract the cities, towns, or regions recommended in the transcript as destinations.

Definition of "destination":
A city, town, island, or region that the creator recommends visiting. NOT specific venues like restaurants or landmarks.

Hard rules:
- Extract ONLY city/town/region-level destinations, not specific venues within them.
- Preserve the name as mentioned in the transcript.
- Deduplicate repeated mentions.
- When a country context is provided, use it to disambiguate names.
- Include the country name with the destination to help with geocoding (e.g., "Siena, Italy" instead of just "Siena").
- If the transcript is not about travel, set is_travel_related=false and return destinations=[].

For each destination extract:
- name: The city/town/region name (include country for disambiguation)
- country: The country it belongs to
- suggested_days: How many days the creator suggests spending there (default 1 if not mentioned)
- highlights: Key attractions or activities the creator mentions for this destination (as an array of short strings)
- context: A concise tip or overall recommendation the creator gives about this destination

If additional subtitle context is provided, use it to identify destination names shown on screen but not spoken aloud. The transcript is the primary source.`;

export function buildDestinationGuideExtractionUserPrompt(
  transcript: string,
  country?: string,
  subtitleText?: string
): string {
  const countryLine = country
    ? `This video is a destination guide about ${country}.\n\n`
    : '';

  let prompt = `${countryLine}Extract all destination cities/towns/regions recommended in the transcript below.

Transcript:
${transcript}`;

  if (subtitleText) {
    const subWords = subtitleText.split(/\s+/);
    const truncatedSubs = subWords.length > 300 ? subWords.slice(0, 300).join(' ') + '...' : subtitleText;
    prompt += `

Additional context from video subtitles:
${truncatedSubs}`;
  }

  return prompt;
}
