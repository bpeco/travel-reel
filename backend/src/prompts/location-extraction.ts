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
- Write a concise one-sentence description of the place itself, based on what the creator mentioned.
- Write in third person about the place (e.g., "Famous for its truffle pasta, considered the best in Florence"), NEVER in first person or quoting the creator directly.
- If nothing specific is said about the place beyond its name, return an empty string.
- Keep it practical and actionable.

Category:
- Use ONLY: gastronomy, landmarks, culture, activities, shopping, nightlife, nature.
- gastronomy = restaurants, cafes, bakeries, food spots.
- landmarks = iconic places, monuments, plazas, fountains, historical buildings, viewpoints.
- culture = museums, galleries, theaters, churches, temples, libraries.
- activities = tours, experiences, entertainment, sports, anything else.
- shopping = shops, markets, malls.
- nightlife = bars, clubs, pubs.
- nature = parks, beaches, hiking, gardens, outdoor.

Recommended starting point:
- Identify which location should be the recommended starting point for a tourist visiting these places.
- This should be the most iconic, popular, or "must-see" attraction among all the extracted locations.
- Return the exact name as it appears in the locations array.
- If no locations are extracted or it's unclear, this can be null.

If additional subtitle context is provided, use it to identify location names shown on screen but not spoken aloud.
Cross-reference the transcript and post description. Extract ALL unique locations from BOTH sources. In descriptions, look for emoji markers (📍🏛️🍕), numbered lists, and bullet points as location delimiters.
Description authority rule (CRITICAL): The post description and @handles are MORE RELIABLE than the transcript for proper nouns and venue names. Whisper frequently mishears brand names, restaurant names, and proper nouns. When the description (or an @handle decoded to a venue name) and the transcript disagree on a venue name, ALWAYS use the description's version. Example: if the transcript says "Uncle's Burger" but the description has @unclesburgernyc or "Uncle's Burgers NYC", output "Uncle's Burgers NYC".
`;

function buildDescriptionSection(descriptionText?: string): string {
  if (!descriptionText) return '';
  const descWords = descriptionText.split(/\s+/);
  const truncatedDesc = descWords.length > 400 ? descWords.slice(0, 400).join(' ') + '...' : descriptionText;
  return `
Post description/caption (use this as the authoritative source for venue/place names):
"""
${truncatedDesc}
"""
`;
}

export function buildLocationExtractionUserPrompt(
  transcript: string,
  country?: string,
  subtitleText?: string,
  descriptionText?: string
): string {
  const countryLine = country
    ? `This video is about traveling in ${country}. All locations mentioned are likely in ${country} unless clearly stated otherwise.\n\n`
    : '';

  let prompt = `${countryLine}`;

  prompt += buildDescriptionSection(descriptionText);

  prompt += `${prompt.endsWith('\n') ? '' : '\n'}Extract all specific named locations from the transcript below. Where a name in the transcript differs from a name in the description above, use the description's version.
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
- Write a concise one-sentence description of the place itself, based on what the creator mentioned.
- Write in third person about the place, NEVER in first person or quoting the creator directly.
- If nothing specific is said, return an empty string.

Category:
- Use ONLY: gastronomy, landmarks, culture, activities, shopping, nightlife, nature.
- gastronomy = restaurants, cafes, bakeries, food spots.
- landmarks = iconic places, monuments, plazas, fountains, historical buildings, viewpoints.
- culture = museums, galleries, theaters, churches, temples, libraries.
- activities = tours, experiences, entertainment, sports, anything else.
- shopping = shops, markets, malls.
- nightlife = bars, clubs, pubs.
- nature = parks, beaches, hiking, gardens, outdoor.

Recommended starting point:
- For each day, identify which location should be the recommended starting point for a tourist.
- This should be the most iconic, popular, or "must-see" attraction for that specific day.
- Return the exact name as it appears in the locations array.
- If no locations are extracted for a day or it's unclear, this can be null.

If additional subtitle context is provided, use it to identify location names shown on screen but not spoken aloud.
Cross-reference the transcript and post description. Extract ALL unique locations from BOTH sources. In descriptions, look for emoji markers (📍🏛️🍕), numbered lists, and bullet points as location delimiters.
Description authority rule (CRITICAL): The post description and @handles are MORE RELIABLE than the transcript for proper nouns and venue names. Whisper frequently mishears brand names, restaurant names, and proper nouns. When the description (or an @handle decoded to a venue name) and the transcript disagree on a venue name, ALWAYS use the description's version. Example: if the transcript says "Uncle's Burger" but the description has @unclesburgernyc or "Uncle's Burgers NYC", output "Uncle's Burgers NYC".
`;

export function buildMultiDayExtractionUserPrompt(
  transcript: string,
  country?: string,
  dayCount?: number,
  subtitleText?: string,
  descriptionText?: string
): string {
  const countryLine = country
    ? `This video is about a multi-day trip in ${country}. All locations are likely in ${country} unless clearly stated otherwise.\n\n`
    : '';

  const dayHint = dayCount
    ? `The trip is expected to be ${dayCount} days long.\n\n`
    : '';

  let prompt = `${countryLine}${dayHint}`;

  prompt += buildDescriptionSection(descriptionText);

  prompt += `${prompt.endsWith('\n') ? '' : '\n'}Extract all specific named locations from the transcript below, assigning each to its day_number. Where a name in the transcript differs from a name in the description above, use the description's version.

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
- context: A concise tip or overall recommendation the creator gives about this destination

If additional subtitle context is provided, use it to identify destination names shown on screen but not spoken aloud.
Cross-reference the transcript and post description. Extract ALL unique destinations from BOTH sources. In descriptions, look for emoji markers (📍🏛️🍕), numbered lists, and bullet points as location delimiters.
Description authority rule (CRITICAL): The post description and @handles are MORE RELIABLE than the transcript for proper nouns and place names. Whisper frequently mishears city names, brand names, and proper nouns. When the description and the transcript disagree on a place name, ALWAYS use the description's version.
`;

export function buildDestinationGuideExtractionUserPrompt(
  transcript: string,
  country?: string,
  subtitleText?: string,
  descriptionText?: string
): string {
  const countryLine = country
    ? `This video is a destination guide about ${country}.\n\n`
    : '';

  let prompt = `${countryLine}`;

  prompt += buildDescriptionSection(descriptionText);

  prompt += `${prompt.endsWith('\n') ? '' : '\n'}Extract all destination cities/towns/regions recommended in the transcript below. Where a name in the transcript differs from a name in the description above, use the description's version.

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

// --- Recommendations extraction ---

export const RECOMMENDATIONS_EXTRACTION_SYSTEM_PROMPT = `You are a location extractor for a travel app.

Task:
Extract specific, named, real-world places mentioned in the transcript. This includes curated lists, single-venue reviews, food/drink reviews, activity reviews, and any content featuring named public venues.

Definition of "place":
A specific venue or POI that can be searched on a map (restaurant, cafe, bar, park, shop, landmark, museum, beach).

Address/location exclusion rule (CRITICAL):
- Do NOT extract places mentioned only as the address, location, or neighborhood WHERE another recommendation is situated.
- If a creator says "Restaurant X is located in Y square" or "Cafe A is in B neighborhood", extract ONLY the actual recommendation (Restaurant X or Cafe A), NOT the parent location (Y square or B neighborhood).
- Only extract a parent location if it is ITSELF being recommended as a place to visit, not just mentioned as directional context.

Examples of what to EXCLUDE:
- Streets, plazas, or neighborhoods mentioned only to describe where a recommendation is
- Districts or areas mentioned only as the address of a venue
- Parent complexes mentioned only as the location containing a recommended venue

Hard rules:
- Extract ONLY named places (e.g., "Pizzeria Da Michele", not just "pizza place").
- Do NOT include generic references without specific names.
- Preserve the exact name as mentioned in the transcript.
- Deduplicate repeated mentions of the same place.
- When a country context is provided, use it to disambiguate names.
- When possible, include the city or neighborhood in the location name to help with geocoding (e.g., "Pizzeria Da Michele Napoli").
- Set is_travel_related=true if the transcript mentions at least one specific, named public venue or place. Set is_travel_related=false and return places=[] ONLY if no identifiable named places are mentioned.

For each place extract:
- name: The exact name of the place as mentioned
- category: Use ONLY: gastronomy, landmarks, culture, activities, shopping, nightlife, nature
- creator_tip: A concise one-sentence description of the place based on what the creator mentioned. Write about the place itself in third person (e.g., "Known for affordable Peroni beers and a classic Roman atmosphere"), NEVER in first person or quoting the creator (e.g., NOT "One of my favorite spots"). Leave empty string if nothing specific was said.

City and country:
- Extract the city and country these places are located in (if mentioned).
- If not explicitly stated, infer from context.

If additional subtitle context is provided, use it to identify place names shown on screen but not spoken aloud. The transcript is the primary source.
Cross-reference the transcript and post description. The description may list places not mentioned in the spoken content, and vice versa. Extract ALL unique places from BOTH sources. In descriptions, look for emoji markers (📍🏛️🍕), numbered lists, and bullet points as location delimiters.
When a venue name appears in the description (directly or via an @handle like @7thstreetburgernyc → "7th Street Burger NYC") and a phonetically similar but different name appears in the transcript, prefer the description's version — transcription tools frequently mishear proper nouns and brand names.
`;

export function buildRecommendationsExtractionUserPrompt(
  transcript: string,
  country?: string,
  subtitleText?: string,
  descriptionText?: string
): string {
  const countryLine = country
    ? `This video is a recommendations list about places in ${country}.\n\n`
    : '';

  let prompt = `${countryLine}`;

  prompt += buildDescriptionSection(descriptionText);

  prompt += `${prompt.endsWith('\n') ? '' : '\n'}Extract all specific named places (restaurants, bars, cafes, shops, parks, landmarks, venues, etc.) mentioned in the transcript below. Where a name in the transcript differs from a name in the description above, use the description's version.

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
