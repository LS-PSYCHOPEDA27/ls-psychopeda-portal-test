-- Clôture d'une demande uniquement après enregistrement d'une remise effective.
create or replace function public.admin_complete_service_request_with_deliverable(
  p_request_id uuid,p_deliverable_note text,p_document_id uuid,p_admin_id uuid
) returns boolean language plpgsql security definer set search_path='' as $function$
declare v_old public.candidate_service_requests%rowtype; v_new jsonb; v_free_slot boolean:=false;
begin
  if p_admin_id is null or not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_deliverable_note,'')))<5 and p_document_id is null then raise exception 'deliverable_required' using errcode='22023'; end if;
  select * into v_old from public.candidate_service_requests where id=p_request_id for update;
  if not found then raise exception 'service_request_not_found' using errcode='P0002'; end if;
  if v_old.request_status in ('completed','cancelled') then raise exception 'service_request_already_closed' using errcode='55000'; end if;
  if v_old.payment_status<>'confirmed' and v_old.service_type='moteur_urgence' then
    select exists(select 1 from public.urgent_engine_reservations r where r.service_request_id=p_request_id and r.reservation_status in ('reserved','fulfilled')) into v_free_slot;
  end if;
  if v_old.payment_status<>'confirmed' and not v_free_slot then raise exception 'service_payment_or_free_slot_required' using errcode='55000'; end if;
  if p_document_id is not null and not exists(select 1 from public.documents d where d.id=p_document_id) then raise exception 'deliverable_document_not_found' using errcode='P0002'; end if;
  update public.candidate_service_requests set request_status='completed',deliverable_status='delivered',deliverable_note=nullif(btrim(p_deliverable_note),''),
    deliverable_document_id=p_document_id,delivered_at=clock_timestamp(),delivered_by=p_admin_id,updated_at=clock_timestamp() where id=p_request_id;
  select to_jsonb(r) into v_new from public.candidate_service_requests r where r.id=p_request_id;
  insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data)
  values('candidate_service_requests',p_request_id::text,'completed_deliverable_delivered',p_admin_id,to_jsonb(v_old),v_new);
  return true;
end;$function$;
revoke all on function public.admin_complete_service_request_with_deliverable(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.admin_complete_service_request_with_deliverable(uuid,text,uuid,uuid) to service_role;
