-- Disable legacy candidate pre-registration gates.
-- Candidate account creation is email-only and must not depend on a service request.
-- Keep the functions in place for any configured Auth Hook, but make them non-blocking.

create or replace function public.hook_require_candidate_preregistration(event jsonb)
returns jsonb
language sql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
  select '{}'::jsonb;
$function$;

create or replace function public.hook_validate_candidate_preregistration(event jsonb)
returns jsonb
language sql
security definer
set search_path to ''
as $function$
  select '{}'::jsonb;
$function$;
