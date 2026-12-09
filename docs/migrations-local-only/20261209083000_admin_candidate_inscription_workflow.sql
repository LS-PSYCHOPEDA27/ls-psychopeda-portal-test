-- À EXAMINER ET À AUTORISER AVANT TOUTE APPLICATION.
-- Workflow admin d’approbation des inscriptions et fixation des frais par formation. Préparé localement uniquement.

alter table public.inscriptions add column if not exists tuition_due integer;
alter table public.inscriptions add column if not exists registration_fee integer not null default 2000;
alter table public.inscriptions drop constraint if exists inscriptions_tuition_due_positive;
alter table public.inscriptions drop constraint if exists inscriptions_registration_fee_nonnegative;
alter table public.inscriptions add constraint inscriptions_tuition_due_positive check (tuition_due is null or tuition_due > 0);
alter table public.inscriptions add constraint inscriptions_registration_fee_nonnegative check (registration_fee >= 0);

drop function if exists public.admin_update_candidate_inscription(uuid,text,text,uuid);

create or replace function public.admin_update_candidate_inscription(
  p_inscription_id uuid,
  p_status text,
  p_admin_note text,
  p_tuition_due integer,
  p_registration_fee integer,
  p_admin_id uuid
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_old public.inscriptions%rowtype;
begin
  if p_admin_id is null or not exists (
    select 1 from public.profiles where id = p_admin_id and role = 'admin'
  ) then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if p_status not in ('approved','rejected','pending') then
    raise exception 'invalid_inscription_status' using errcode = '22023';
  end if;
  if p_status='approved' and (coalesce(p_tuition_due,0)<=0 or coalesce(p_registration_fee,-1)<0) then
    raise exception 'tuition_due_required' using errcode = '22023';
  end if;
  select * into v_old from public.inscriptions where id = p_inscription_id for update;
  if not found then raise exception 'inscription_not_found' using errcode = 'P0002'; end if;

  update public.inscriptions
  set status = p_status,
      approved_by = case when p_status = 'approved' then p_admin_id else null end,
      approved_at = case when p_status = 'approved' then clock_timestamp() else null end,
      admin_note = nullif(left(coalesce(p_admin_note,''),500),''),
      tuition_due = case when p_status='approved' then p_tuition_due else tuition_due end,
      registration_fee = case when p_status='approved' then p_registration_fee else registration_fee end,
      updated_at = clock_timestamp()
  where id = p_inscription_id;

  insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data)
  values (
    'inscriptions', p_inscription_id::text, p_status, p_admin_id, to_jsonb(v_old),
    (select to_jsonb(i) from public.inscriptions i where i.id = p_inscription_id)
  );
  return true;
end;
$function$;

revoke all on function public.admin_update_candidate_inscription(uuid,text,text,integer,integer,uuid) from public, anon, authenticated;
grant execute on function public.admin_update_candidate_inscription(uuid,text,text,integer,integer,uuid) to service_role;
