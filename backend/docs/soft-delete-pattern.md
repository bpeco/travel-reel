# Soft Delete Pattern

## Philosophy

**"Nunca deberiamos BORRAR registros de la base de datos. NUNCA. Siempre usar deleted_at y solo mostrar los que dicho campo sea nulo."**

All delete operations in Travel-Reel use soft deletes with the `deleted_at` timestamp column. No records are permanently removed from the database.

## Implementation

### Database Schema

All tables that support deletion have a `deleted_at` column:
- `trips` - soft delete via user action
- `reels` - soft delete via trip deletion cascade
- `itineraries` - soft delete via trip deletion or user action
- `itinerary_days` - soft delete via itinerary deletion or user removal
- `stops` - **uses only `deleted_at`** (removed_at column removed as of 2026-02-16)
- `trip_places` - soft delete via user action

### Query Pattern

Always filter soft-deleted records:
```typescript
const { data } = await supabase
  .from('table_name')
  .select('*')
  .is('deleted_at', null);
```

### Delete Pattern

Set `deleted_at` timestamp instead of using `.delete()`:
```typescript
const { error } = await supabase
  .from('table_name')
  .update({ deleted_at: new Date().toISOString() })
  .eq('id', recordId);
```

### Historical Context: removed_at Consolidation

Prior to 2026-02-16, the `stops` table had TWO soft-delete columns:
- `deleted_at` - system-level deletion
- `removed_at` - user-initiated removal

**Problem:** This dual-column approach caused:
1. Query complexity (every query needed `.is('deleted_at', null).is('removed_at', null)`)
2. Semantic confusion (both meant "not visible")
3. Code duplication across all stop queries

**Solution:** Migration `consolidate_stops_soft_delete.sql` removed `removed_at`:
1. Copied any existing `removed_at` values to `deleted_at` (data preservation)
2. Dropped `removed_at` column
3. Updated `idx_stops_active` index to use only `deleted_at`
4. All code now checks only `.is('deleted_at', null)`

## Audit Results (2026-02-16)

**No hard deletes found!** ✓

All delete operations properly use soft deletes:
- `trip_places.deleteTripPlace()` → sets `deleted_at`
- `stops.removeStop()` → sets `deleted_at` (changed from `removed_at`)
- `itinerary_days.removeDay()` → sets `deleted_at` on day and cascades to stops

## Testing

### Unit Tests
- `backend/tests/unit/soft-delete-consolidation.test.ts` - Documents schema change
- `travel-reel/__tests__/api-delete-requests.test.ts` - Verifies Content-Type header fix

### Integration Tests
To verify soft deletes work correctly:
1. Create a record
2. Soft delete it (should set `deleted_at`)
3. Query with `.is('deleted_at', null)` (record should not appear)
4. Query without filter (record should still exist with `deleted_at` timestamp)

## Related Bug Fix: Content-Type Header

**Issue:** Frontend `request()` function in `travel-reel/services/api.ts` always sent `Content-Type: application/json` header, even for DELETE requests without a body. Fastify 5 saw that header, tried to parse the empty body as JSON, and returned 400 `Unexpected end of JSON input`.

**Fix:** Modified `getAuthHeaders()` to accept `includeContentType` parameter. Only set `Content-Type` when body is present:
```typescript
const headers = await getAuthHeaders(body !== undefined);
```

**Result:** DELETE requests (removeStop, removeDay, deleteTripPlace) no longer send Content-Type header, preventing Fastify parse error.

## Best Practices

1. **Never use `.delete()`** - Always use `.update({ deleted_at: ... })`
2. **Always filter** - Add `.is('deleted_at', null)` to all SELECT queries
3. **Cascade deletes** - When deleting a parent, soft-delete all children
4. **Single column** - Use only `deleted_at` for all soft deletes (no secondary columns)
5. **Document reason** - Add comments explaining why a record was soft-deleted

## Examples

### Good ✓
```typescript
// Soft delete a stop
await supabase
  .from('stops')
  .update({ deleted_at: new Date().toISOString() })
  .eq('id', stopId);

// Query active stops only
const { data } = await supabase
  .from('stops')
  .select('*')
  .eq('itinerary_id', itineraryId)
  .is('deleted_at', null);
```

### Bad ✗
```typescript
// NEVER do this - hard delete!
await supabase
  .from('stops')
  .delete()
  .eq('id', stopId);

// Missing soft delete filter
const { data } = await supabase
  .from('stops')
  .select('*')
  .eq('itinerary_id', itineraryId);
  // ❌ Will return deleted stops!
```

## Future Considerations

- **Resurrection:** If you need to restore a soft-deleted record, set `deleted_at = NULL`
- **Cleanup:** For GDPR compliance, you may need a background job to permanently delete records older than X days
- **Audit trail:** Consider adding `deleted_by` and `deletion_reason` columns for compliance
