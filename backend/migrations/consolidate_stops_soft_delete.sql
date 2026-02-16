-- Migration: Consolidate stops soft delete columns
-- Date: 2026-02-16
-- Purpose: Remove `removed_at` column and use only `deleted_at` for all soft deletes
-- This aligns with project standard: "Nunca deberiamos BORRAR registros de la base de datos. NUNCA."

BEGIN;

-- Step 1: Preserve any data from removed_at by copying to deleted_at
-- (Only copy if deleted_at is NULL, to avoid overwriting explicit deletes)
UPDATE stops
SET deleted_at = removed_at
WHERE removed_at IS NOT NULL
  AND deleted_at IS NULL;

-- Step 2: Drop the removed_at column
ALTER TABLE stops
DROP COLUMN IF EXISTS removed_at;

-- Step 3: Update the idx_stops_active index to use only deleted_at
-- First drop the old index
DROP INDEX IF EXISTS idx_stops_active;

-- Recreate with simpler condition (only deleted_at)
CREATE INDEX idx_stops_active
ON stops (itinerary_id, day_id, order_index)
WHERE deleted_at IS NULL;

-- Step 4: Add comment to document soft delete pattern
COMMENT ON COLUMN stops.deleted_at IS 'Soft delete timestamp - set when stop is removed by user or day is deleted. NULL = active.';

COMMIT;
