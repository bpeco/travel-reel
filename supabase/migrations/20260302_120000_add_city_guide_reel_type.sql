-- Add 'city-guide' to the reels.reel_type CHECK constraint
ALTER TABLE public.reels DROP CONSTRAINT reels_reel_type_check;
ALTER TABLE public.reels ADD CONSTRAINT reels_reel_type_check
  CHECK (reel_type = ANY (ARRAY['single-day'::text, 'multi-day'::text, 'destination-guide'::text, 'recommendations'::text, 'city-guide'::text]));
