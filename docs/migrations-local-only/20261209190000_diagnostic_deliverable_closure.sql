-- Suivi du livrable Auscultation et clôture après paiement confirmé.
alter table public.diagnostic_requests
  add column if not exists deliverable_status text not null default 'not_started' check (deliverable_status in ('not_started','in_preparation','ready','delivered')),
  add column if not exists deliverable_note text,
  add column if not exists delivered_at timestamptz,
  add column if not exists delivered_by uuid references auth.users(id) on delete set null;

create or replace function public.admin_complete_diagnostic_with_deliverable(
  p_diagnostic_request_id uuid,p_deliverable_note text,p_admin_id uuid
) returns boolean language plpgsql security definer set search_path='' as $function$
declare v_old public.diagnostic_requests%rowtype; v_new jsonb;
begin
  if p_admin_id is null or not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_deliverable_note,'')))<5 then raise exception 'deliverable_required' using errcode='22023'; end if;
  select * into v_old from public.diagnostic_requests where id=p_diagnostic_request_id for update;
  if not found then raise exception 'diagnostic_request_not_found' using errcode='P0002'; end if;
  if v_old.request_status in ('completed','cancelled') then raise exception 'diagnostic_request_already_closed' using errcode='55000'; end if;
  if v_old.payment_status<>'confirmed' then raise exception 'diagnostic_payment_required' using errcode='55000'; end if;
  update public.diagnostic_requests set request_status='completed',deliverable_status='delivered',deliverable_note=btrim(p_deliverable_note),delivered_at=clock_timestamp(),delivered_by=p_admin_id,updated_at=clock_timestamp() where id=p_diagnostic_request_id;
  select to_jsonb(d) into v_new from public.diagnostic_requests d where d.id=p_diagnostic_request_id;
  insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data)
  values('diagnostic_requests',p_diagnostic_request_id::text,'completed_deliverable_delivered',p_admin_id,to_jsonb(v_old),v_new);
  return true;
end;$function$;
revoke all on function public.admin_complete_diagnostic_with_deliverable(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_complete_diagnostic_with_deliverable(uuid,text,uuid) to service_role;
