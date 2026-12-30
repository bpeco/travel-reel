-- ============================================================
-- Open registration: anyone can sign up again
-- Restores handle_new_user() to its original version, undoing the
-- email check added in 20260312_120000_waitlist_gating.sql.
-- The waitlist_emails table and its data are kept.
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$;
