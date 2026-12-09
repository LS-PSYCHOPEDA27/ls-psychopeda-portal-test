-- À EXAMINER ET À AUTORISER AVANT TOUTE APPLICATION.
-- Migration additive préparée localement pour le workflow des demandes publiques.
-- Ne pas exécuter automatiquement au build ni au déploiement.

create or replace function public.admin_update_candidate_service_request(
  p_request_id uuid,
  p_request_status text,
  p_admin_id uuid
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_old public.candidate_service_requests%rowtype;
begin
  if p_admin_id is null or not exists (
    select 1 from public.profiles where id = p_admin_id and role = 'admin'
  ) then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if p_request_status not in ('in_review','completed','cancelled') then
    raise exception 'invalid_request_status' using errcode = '22023';
  end if;

  select * into v_old
  from public.candidate_service_requests
  where id = p_request_id
  for update;
  if not found then
    raise exception 'service_request_not_found' using errcode = 'P0002';
  end if;

  if v_old.request_status = p_request_status then return true; end if;
  if v_old.request_status in ('completed','cancelled') then
    raise exception 'service_request_already_closed' using errcode = '55000';
  end if;

  update public.candidate_service_requests
  set request_status = p_request_status, updated_at = clock_timestamp()
  where id = p_request_id;

  insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data)
  values (
    'candidate_service_requests', p_request_id::text, p_request_status, p_admin_id,
    to_jsonb(v_old),
    (select to_jsonb(r) from public.candidate_service_requests r where r.id = p_request_id)
  );
  return true;
end;
$function$;

revoke all on function public.admin_update_candidate_service_request(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.admin_update_candidate_service_request(uuid,text,uuid) to service_role;
