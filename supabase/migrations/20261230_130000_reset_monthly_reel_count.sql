-- ============================================================
-- Reset the free-tier reel counter every month
-- profiles.reels_processed_this_month was only ever incremented,
-- so the "10 reels per month" limit was really 10 reels forever.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

-- 1st of each month, 00:00 UTC. Scheduling by name is idempotent.
SELECT cron.schedule(
  'reset-monthly-reel-count',
  '0 0 1 * *',
  $$UPDATE public.profiles SET reels_processed_this_month = 0 WHERE reels_processed_this_month <> 0$$
);

-- Clear counts left over from previous months. Users who already added
-- reels this month are skipped, so running this again is safe.
UPDATE public.profiles p
SET reels_processed_this_month = 0
WHERE p.reels_processed_this_month <> 0
  AND NOT EXISTS (
    SELECT 1 FROM public.trip_reels tr
    WHERE tr.added_by_user_id = p.id
      AND tr.created_at >= date_trunc('month', now())
  );
