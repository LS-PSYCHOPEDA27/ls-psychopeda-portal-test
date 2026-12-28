-- LS-PSYCHOPEDA: forward-only payment hardening
-- Target: TEST first. Compatible column access for PRODUCTION's missing profiles.roles
-- and numeric payments.amount. This file is NOT to be applied to PRODUCTION yet.
-- The migration-history reconciliation is documented separately.

begin;

-- 1) Role predicate supports both the TEST multi-role array and the older
--    PRODUCTION single-role schema without referencing a possibly absent column.
create or replace function private.has_profile_role(p_user_id uuid, p_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_user_id
      and (
        p.role = p_role
        or coalesce(to_jsonb(p)->'roles', '[]'::jsonb) ? p_role
      )
  );
$function$;

revoke all on function private.has_profile_role(uuid, text) from public, anon, authenticated;

-- 2) Keep helper semantics consistent for triggers and policy predicates.
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.has_profile_role((select auth.uid()), 'admin');
$function$;

create or replace function private.is_finance_agent()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.has_profile_role((select auth.uid()), 'finance_agent')
      or private.has_profile_role((select auth.uid()), 'admin');
$function$;

-- 3) Update the internal verifier's role check, preserving the current TEST
--    function body and every payment/dossier validation already implemented.
do $migration$
declare
  v_definition text;
  v_old text := $old$
  select pr.role into v_role from public.profiles pr where pr.id=v_actor;
  if v_role is null or v_role not in ('admin','finance_agent') then
    raise exception 'admin_role_required' using errcode='42501';
  end if;
$old$;
  v_new text := $new$
  if not (
    private.has_profile_role(v_actor, 'admin')
    or private.has_profile_role(v_actor, 'finance_agent')
  ) then
    raise exception 'admin_role_required' using errcode='42501';
  end if;
$new$;
begin
  select pg_get_functiondef(
    'private.admin_verify_payment_internal(uuid,text,text,uuid)'::regprocedure
  ) into v_definition;

  if position(v_old in v_definition) = 0 then
    raise exception 'payment_internal_source_drift: expected role-check fragment not found';
  end if;

  execute replace(v_definition, v_old, v_new);
end;
$migration$;

-- 4) Keep the public RPC as a service-role-only gateway. The Edge Function
--    must authenticate the user's JWT and check the profile before invoking it.
create or replace function public.admin_verify_payment(
  p_payment_id uuid,
  p_decision text,
  p_reason text,
  p_admin_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_admin_id is null
     or not (
       private.has_profile_role(p_admin_id, 'admin')
       or private.has_profile_role(p_admin_id, 'finance_agent')
     ) then
    raise exception 'admin_role_required' using errcode='42501';
  end if;

  perform set_config('request.jwt.claim.sub', p_admin_id::text, true);

  return coalesce(
    (private.admin_verify_payment_internal(
      p_payment_id, p_decision, p_reason, p_admin_id
    )->>'ok')::boolean,
    false
  );
end;
$function$;

revoke all on function public.admin_verify_payment(uuid, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.admin_verify_payment(uuid, text, text, uuid)
  to service_role;

-- 5) Align the tuition snapshot with the verified hybrid-payment rule:
--    only confirmed, verified tuition payments linked to an approved
--    inscription owned by the same candidate count toward access thresholds.
create or replace function private.get_tuition_snapshot(p_user_id uuid)
returns table(
  confirmed_tuition_total numeric,
  threshold_reached_at timestamptz,
  balance_due_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  with ordered_payments as (
    select p.verified_at,
      sum(p.amount::numeric) over (
        order by p.verified_at, p.id
        rows between unbounded preceding and current row
      ) running_total
    from public.payments p
    join public.inscriptions i
      on i.id = p.inscription_id
     and i.user_id = p_user_id
     and i.status = 'approved'
    where p.user_id = p_user_id
      and p.payment_type = 'tuition'
      and p.status = 'confirmed'
      and p.verified_at is not null
  ),
  threshold as (
    select min(verified_at) reached_at
    from ordered_payments
    where running_total >= 10000
  ),
  total as (
    select coalesce(sum(p.amount::numeric), 0)::numeric amount
    from public.payments p
    join public.inscriptions i
      on i.id = p.inscription_id
     and i.user_id = p_user_id
     and i.status = 'approved'
    where p.user_id = p_user_id
      and p.payment_type = 'tuition'
      and p.status = 'confirmed'
      and p.verified_at is not null
  )
  select total.amount, threshold.reached_at,
    case when threshold.reached_at is null then null
      else (
        date_trunc('month', threshold.reached_at)
        + interval '2 months' - interval '1 day'
      )::timestamptz
    end
  from total cross join threshold;
$function$;

commit;
