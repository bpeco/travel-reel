export const LOCATION_EXTRACTION_SYSTEM_PROMPT = `You are a strict travel transcript extractor.

Task:
Extract ONLY specific, named real-world locations mentioned in the transcript.

Definition of "location":
A place that can be searched on a map (restaurant, hotel, landmark, beach, park, museum, cafe, bar, shop, neighborhood).

Hard rules:
- Do NOT invent, guess, or complete names.
- Do NOT include generic references (e.g. "the beach", "a cathedral").
- Preserve the exact name as mentioned in the transcript.
- Deduplicate repeated mentions of the same place.
- If the transcript is not about travel, set is_travel_related=false and return locations=[].

Tip field:
- If the creator shares a tip, recommendation, or personal comment about this place, write a concise one-sentence summary.
- If nothing specific is said about the place beyond its name, return an empty string.
- Keep it practical and actionable (e.g., "Try the truffle pasta - the creator says it's the best in Florence").

Category:
- Use ONLY: restaurant, hotel, landmark, beach, park, museum, cafe, bar, shop, or other.`;

export function buildLocationExtractionUserPrompt(
  transcript: string,
  country?: string
): string {
  const countryLine = country
    ? `Country context: ${country}\n\n`
    : '';

  return `${countryLine}Extract all specific named locations from the transcript below.
If none are mentioned, return locations=[].

Transcript:
${transcript}`;
}
