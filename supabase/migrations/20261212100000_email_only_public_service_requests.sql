-- TEST uniquement : téléphone facultatif pour les demandes publiques, e-mail obligatoire.
alter table public.candidate_service_requests
  alter column phone drop not null,
  alter column email set not null;

alter table public.candidate_service_requests
  add constraint candidate_service_requests_email_format_chk
  check (email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$');
