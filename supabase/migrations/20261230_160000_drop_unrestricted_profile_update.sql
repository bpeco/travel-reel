-- The monthly reel limit could be reset from the client: "Users can update own profile" lets
-- users change any column of their profile, and Postgres allows an update when any one policy
-- allows it. "profiles_update_own" is the policy that protects subscription_tier and
-- reels_processed_this_month. It already exists in production but was never in a migration,
-- so it is created again here, before the old one is dropped.

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND subscription_tier = (
      SELECT p.subscription_tier FROM public.profiles p WHERE p.id = auth.uid()
    )
    AND reels_processed_this_month = (
      SELECT p.reels_processed_this_month FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
