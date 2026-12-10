create or replace function public.hook_validate_candidate_preregistration(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_phone text;
  v_local text;
  v_exists boolean;
  v_user jsonb;
begin
  v_user := coalesce(event->'user', '{}'::jsonb);

  -- Auth-managed administrator accounts created through a trusted server flow remain allowed.
  if coalesce(v_user->'app_metadata'->>'role', '') = 'admin' then
    return '{}'::jsonb;
  end if;

  -- Email-only identities are outside this phone-based candidate gate.
  if nullif(v_user->>'phone', '') is null then
    return '{}'::jsonb;
  end if;

  v_phone := regexp_replace(v_user->>'phone', '[^0-9]', '', 'g');
  if left(v_phone, 3) = '225' then
    v_local := substr(v_phone, 4);
  else
    v_local := v_phone;
  end if;

  if v_local !~ '^(01|05|07)[0-9]{8}$' then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Inscription non autorisée. Vérifiez votre dossier auprès de la Direction.'
      )
    );
  end if;

  select exists (
    select 1
    from public.candidate_service_requests r
    where r.service_type = 'registration'
      and r.phone = '+225' || v_local
      and r.request_status in ('received', 'in_review', 'completed')
  ) into v_exists;

  if not v_exists then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Inscription non autorisée. Vérifiez votre dossier auprès de la Direction.'
      )
    );
  end if;

  return '{}'::jsonb;
end;
$function$;

revoke all on function public.hook_validate_candidate_preregistration(jsonb) from public;
revoke all on function public.hook_validate_candidate_preregistration(jsonb) from anon, authenticated;
grant execute on function public.hook_validate_candidate_preregistration(jsonb) to supabase_auth_admin;
