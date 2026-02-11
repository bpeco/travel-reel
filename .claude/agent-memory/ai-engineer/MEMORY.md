# AI Engineer Memory - TravelReel

## OpenAI Model Updates

### gpt-4.1-mini Migration (2026-02-10)
- Successfully migrated from `gpt-4o-mini` to `gpt-4.1-mini` in location extraction service
- Updated both occurrences: `extractLocations()` and `extractDestinations()` functions
- Model change required in lines 232 and 291 of `location-extraction.service.ts`
- No breaking changes to function calling schema — fully backward compatible

## Location Extraction Enhancements

### Recommended Starting Point Feature
- Added `recommended_start` field to single-day extraction tool schema
- Added `recommended_starts_by_day` array to multi-day extraction tool schema
- Multi-day schema includes array of `{day_number, location_name}` objects for per-day recommendations
- LLM instructed to identify the most iconic/popular/must-see attraction as starting point
- Field must match exactly one of the extracted location names for easy downstream lookup

### Implementation Pattern
```typescript
// Single-day tool schema addition:
recommended_start: {
  type: 'string',
  description: 'The name of the location that should be the recommended starting point...'
}

// Multi-day tool schema addition:
recommended_starts_by_day: {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      day_number: { type: 'integer' },
      location_name: { type: 'string' }
    }
  }
}
```

### Type Flow
- `ExtractionResult` interface (service) → `recommendedStartLocationName?: string`
- `JobResult` interface (job.types.ts and api.types.ts) → `recommendedStartLocationName?: string`
- Frontend `JobResult` interface (travel-reel/types/api.types.ts) → same field
- Passed through `buildJobResult()` function in process-reel route

## Prompt Design Notes

### System Prompt Updates
- Added "Recommended starting point" section to both single-day and multi-day system prompts
- Instruction: identify most iconic/popular/must-see attraction
- Return exact name as it appears in locations array
- Nullable if no locations or unclear
- Multi-day variant: per-day recommendations for each day's locations

## Validation Logic (2026-02-10)

### Post-Parse Validation for recommended_start
Added validation in `location-extraction.service.ts` after LLM returns function call response:

1. **Single-day**: Validates `args.recommended_start` matches one of `args.locations[].name`
   - If match → use it
   - If no match → apply fallback:
     - Try: first location with priority category (landmark, museum, monument, beach, park)
     - Else: first location in array
     - Else: undefined
   - Logs warning when fallback is triggered

2. **Multi-day**: Validates each day's `recommended_starts_by_day[].location_name` against locations for that day
   - Logs warning for each day with invalid match
   - Uses first day's recommendation as overall `recommendedStartLocationName` (if valid)
   - Current return structure only supports single recommended start (not per-day array)

### Rationale
- LLM occasionally returns hallucinated or paraphrased location names
- Validation ensures downstream code can rely on exact name match for lookup
- Fallback prioritizes tourist-focused categories to maintain user intent
- Warnings enable monitoring of LLM accuracy without breaking functionality

## Testing Recommendations
- Verify LLM returns valid location names from the extracted list
- Test with 0 locations (should return null)
- Test with multi-day reels (should return array with per-day recommendations)
- Test edge cases: single location (should return that location), all equally popular (LLM chooses one)
- Test validation fallback: intentionally provide mismatched recommended_start to verify fallback logic
- Measure token cost impact (minimal — single string field)

## File Locations
- Prompts: `/Users/Bauti/Development/TravelReel/backend/src/prompts/location-extraction.ts`
- Service: `/Users/Bauti/Development/TravelReel/backend/src/services/location-extraction.service.ts`
- Backend types: `/Users/Bauti/Development/TravelReel/backend/src/types/job.types.ts`, `api.types.ts`
- Frontend types: `/Users/Bauti/Development/TravelReel/travel-reel/types/api.types.ts`
- Route: `/Users/Bauti/Development/TravelReel/backend/src/routes/process-reel.ts`
