-- ============================================================
-- Waitlist gating: block signup for non-approved emails
-- ============================================================

-- 1. Create waitlist_emails table
CREATE TABLE public.waitlist_emails (
  email VARCHAR PRIMARY KEY,
  name VARCHAR,
  status VARCHAR DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
  created_at TIMESTAMPTZ DEFAULT now(),
  approved_at TIMESTAMPTZ
);

ALTER TABLE public.waitlist_emails ENABLE ROW LEVEL SECURITY;

-- Landing page (anon) can insert new emails
CREATE POLICY "Anyone can join waitlist"
  ON public.waitlist_emails FOR INSERT
  WITH CHECK (true);

-- Only service_role can read/update (admin via Dashboard)
CREATE POLICY "Service role full access"
  ON public.waitlist_emails FOR ALL
  USING (auth.role() = 'service_role');

-- 2. Modify handle_new_user() to check waitlist before creating profile
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  is_approved BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.waitlist_emails
    WHERE email = NEW.email AND status = 'approved'
  ) INTO is_approved;

  IF NOT is_approved THEN
    RAISE EXCEPTION 'Registration is currently limited to approved users. Join our waitlist at reelify.app';
  END IF;

  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$;
