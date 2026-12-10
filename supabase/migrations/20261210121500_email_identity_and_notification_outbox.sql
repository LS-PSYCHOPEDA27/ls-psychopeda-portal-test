-- LS-PSYCHOPEDA email-first identity transition (TEST project)
-- Historical phone values are retained as contact data; they are no longer authentication identifiers.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email text;

UPDATE public.profiles AS p
SET email = lower(u.email)
FROM auth.users AS u
WHERE u.id = p.id
  AND (p.email IS NULL OR btrim(p.email) = '')
  AND u.email IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_lower_unique
  ON public.profiles (lower(email))
  WHERE email IS NOT NULL AND btrim(email) <> '';

ALTER TABLE public.diagnostic_requests
  ADD COLUMN IF NOT EXISTS email text;

ALTER TABLE public.prospect_attribution_events
  ADD COLUMN IF NOT EXISTS email text;

ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS email text;

ALTER TABLE public.support_ticket_messages
  ADD COLUMN IF NOT EXISTS sender_email text;

CREATE TABLE IF NOT EXISTS public.email_notification_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  source_table text NOT NULL,
  source_id uuid,
  recipient_emails text[] NOT NULL DEFAULT ARRAY[
    'ls-psychopeda.contact@gmail.com',
    'agnimeladouaikpajb8@gmail.com'
  ]::text[],
  subject text NOT NULL,
  body_text text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','sent','failed')),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

CREATE INDEX IF NOT EXISTS email_notification_outbox_pending_idx
  ON public.email_notification_outbox (created_at)
  WHERE status = 'pending';

ALTER TABLE public.email_notification_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.email_notification_outbox FROM anon, authenticated;
