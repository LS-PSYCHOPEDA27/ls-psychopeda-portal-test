-- Enforce email identity for all new candidate records while preserving legacy rows.
-- NOT VALID leaves historical records untouched but enforces the check for new inserts/updates.

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_email_required_new_rows
  CHECK (email IS NOT NULL AND btrim(email) <> '') NOT VALID;

ALTER TABLE public.candidate_service_requests
  ADD CONSTRAINT candidate_service_requests_email_required_new_rows
  CHECK (email IS NOT NULL AND btrim(email) <> '') NOT VALID;

ALTER TABLE public.diagnostic_requests
  ADD CONSTRAINT diagnostic_requests_email_required_new_rows
  CHECK (email IS NOT NULL AND btrim(email) <> '') NOT VALID;

ALTER TABLE public.support_tickets
  ADD CONSTRAINT support_tickets_email_required_new_rows
  CHECK (email IS NOT NULL AND btrim(email) <> '') NOT VALID;

ALTER TABLE public.support_ticket_messages
  ADD CONSTRAINT support_ticket_messages_sender_email_required_new_rows
  CHECK (sender_email IS NOT NULL AND btrim(sender_email) <> '') NOT VALID;
