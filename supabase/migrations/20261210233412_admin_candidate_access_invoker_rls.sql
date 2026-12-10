grant update (access_mode, access_mode_reason) on public.profiles to authenticated;
grant insert on public.admin_audit_log to authenticated;
grant usage, select on sequence public.admin_audit_log_id_seq to authenticated;

drop policy if exists profiles_admin_update_access_mode on public.profiles;
create policy profiles_admin_update_access_mode
on public.profiles
for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

drop policy if exists admin_audit_insert_admin on public.admin_audit_log;
create policy admin_audit_insert_admin
on public.admin_audit_log
for insert
to authenticated
with check (
  (select private.is_admin())
  and actor_user_id = (select auth.uid())
);

create or replace function public.admin_set_candidate_access_mode(
  p_candidate_id uuid,
  p_access_mode text,
  p_reason text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_admin_id uuid := (select auth.uid());
  v_old public.profiles%rowtype;
  v_new public.profiles%rowtype;
  v_reason text := left(btrim(coalesce(p_reason, '')), 500);
begin
  if v_admin_id is null or not exists (
    select 1 from public.profiles
    where id = v_admin_id and role = 'admin'
  ) then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  if p_access_mode is null or p_access_mode not in ('active', 'veille') then
    raise exception 'invalid_access_mode' using errcode = '22023';
  end if;

  if p_access_mode = 'veille' and char_length(v_reason) < 5 then
    raise exception 'access_reason_required' using errcode = '22023';
  end if;

  select * into v_old
  from public.profiles
  where id = p_candidate_id and role = 'candidate'
  for update;

  if not found then
    raise exception 'candidate_not_found' using errcode = 'P0002';
  end if;

  update public.profiles
  set access_mode = p_access_mode,
      access_mode_reason = case when p_access_mode = 'veille' then v_reason else null end
  where id = p_candidate_id
  returning * into v_new;

  insert into public.admin_audit_log(
    table_name, record_id, action, actor_user_id, old_data, new_data
  ) values (
    'profiles', p_candidate_id::text,
    case when p_access_mode = 'active' then 'candidate_access_activated' else 'candidate_access_suspended' end,
    v_admin_id, to_jsonb(v_old), to_jsonb(v_new)
  );

  return jsonb_build_object(
    'candidate_id', v_new.id,
    'access_mode', v_new.access_mode,
    'access_mode_reason', v_new.access_mode_reason,
    'updated_at', clock_timestamp()
  );
end;
$function$;

revoke all on function public.admin_set_candidate_access_mode(uuid, text, text) from public;
revoke all on function public.admin_set_candidate_access_mode(uuid, text, text) from anon;
grant execute on function public.admin_set_candidate_access_mode(uuid, text, text) to authenticated;