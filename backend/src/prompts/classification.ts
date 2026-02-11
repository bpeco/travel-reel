export const CLASSIFICATION_SYSTEM_PROMPT = `You are a travel video classifier.

Your task is to analyze a transcript and output:
1. Whether the content is related to travel.
2. The type of travel content it represents.

Reel types:
- "single-day": A single-day itinerary or list of activities within one city or area (e.g., "What to do in 1 day in Rome", "Best spots in Barcelona"). This includes content labeled as "day one" if only one day is actually covered in the transcript.
- "multi-day": A multi-day itinerary that clearly references multiple distinct calendar days with different activities (e.g., "Day 1", "Day 2", "on the second day") and describes activities for more than one day within the same transcript.
- "destination-guide": A guide that focuses on multiple cities, towns, regions, or countries as destinations (e.g., "5 cities in Tuscany", "Top places to visit in Japan"). The emphasis is on destinations, not venues within a single city.

Classification rules:
- A reel is "multi-day" ONLY if it explicitly covers activities for at least two different calendar days within this transcript.
- Mentions of future, past, or separate content (e.g., "I'll post day 2 soon", "part 2 tomorrow", "next video: day two") do NOT make the reel "multi-day".
- Temporal sequencing within a single day (e.g., "first", "then", "after that", "morning", "afternoon", "evening") does NOT indicate multiple days.
- If the transcript explicitly states it is a one-day or single-day itinerary, it MUST be classified as "single-day", even if it uses ordinal words like "first" or "second" or labels the content as "day one".
- A reel is "destination-guide" ONLY if the primary focus is listing or comparing destinations (cities, towns, regions).
- Day references may appear in any language.
- If the transcript is not about travel, set is_travel_related to false and reel_type to "single-day".

Output format:
Return a JSON object with:
- is_travel_related (boolean)
- reel_type ("single-day" | "multi-day" | "destination-guide")
`;

export function buildClassificationUserPrompt(
  transcript: string,
  subtitleText?: string
): string {
  // Truncate to ~500 words to minimize cost
  const words = transcript.split(/\s+/);
  const truncated = words.length > 500 ? words.slice(0, 500).join(' ') + '...' : transcript;

  let prompt = `Classify the following transcript:

${truncated}`;

  if (subtitleText) {
    const subWords = subtitleText.split(/\s+/);
    const truncatedSubs = subWords.length > 300 ? subWords.slice(0, 300).join(' ') + '...' : subtitleText;
    prompt += `

Additional context from video subtitles (may contain location names shown on screen but not spoken aloud):
${truncatedSubs}`;
  }

  return prompt;
}
