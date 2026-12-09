-- À EXAMINER ET À AUTORISER AVANT APPLICATION.
-- Lie les demandes publiques à une déclaration de paiement et met à jour leur état atomiquement.

alter table public.candidate_service_requests
  drop constraint if exists candidate_service_requests_service_type_check;
alter table public.candidate_service_requests
  add constraint candidate_service_requests_service_type_check
  check (service_type = any (array['registration','diagnostic','plan_cadenas','premium_guide','moteur_urgence','coffre_fort']));

alter table public.payments
  add column if not exists service_request_id uuid references public.candidate_service_requests(id) on delete restrict;
alter table public.payments
  add column if not exists inscription_id uuid references public.inscriptions(id) on delete restrict;
create index if not exists payments_service_request_id_idx on public.payments(service_request_id) where service_request_id is not null;
create index if not exists payments_inscription_id_idx on public.payments(inscription_id) where inscription_id is not null;
create unique index if not exists payments_one_live_service_request on public.payments(service_request_id) where service_request_id is not null and status in ('pending','confirmed');
create unique index if not exists payments_one_live_diagnostic_request on public.payments(diagnostic_request_id) where diagnostic_request_id is not null and status in ('pending','confirmed');

create or replace function public.admin_verify_payment(p_payment_id uuid, p_decision text, p_reason text, p_admin_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_old public.payments%rowtype;
  v_request_old public.candidate_service_requests%rowtype;
begin
  if p_admin_id is null or not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then
    raise exception 'admin_required' using errcode='42501';
  end if;
  if p_decision not in ('confirmed','rejected') then raise exception 'invalid_decision' using errcode='22023'; end if;
  if p_decision='rejected' and char_length(btrim(coalesce(p_reason,'')))=0 then
    raise exception 'rejection_reason_required' using errcode='22023';
  end if;
  select * into v_old from public.payments where id=p_payment_id for update;
  if not found then raise exception 'payment_not_found' using errcode='P0002'; end if;
  if v_old.status<>'pending' then
    if v_old.status=p_decision then return true; end if;
    raise exception 'payment_already_decided' using errcode='55000';
  end if;
  update public.payments set status=p_decision,verified_by=p_admin_id,verified_at=clock_timestamp(),
    confirmed_at=case when p_decision='confirmed' then clock_timestamp() else null end
  where id=p_payment_id;
  insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data)
  values('payments',p_payment_id::text,p_decision,p_admin_id,to_jsonb(v_old),
    (select to_jsonb(p) from public.payments p where p.id=p_payment_id));

  if v_old.diagnostic_request_id is not null then
    update public.diagnostic_requests set payment_status=p_decision,
      payment_verified_by=p_admin_id,payment_verified_at=clock_timestamp(),
      payment_rejection_reason=case when p_decision='rejected' then left(coalesce(p_reason,''),500) else null end,
      updated_at=clock_timestamp()
    where id=v_old.diagnostic_request_id;
  end if;

  if v_old.service_request_id is not null then
    select * into v_request_old from public.candidate_service_requests where id=v_old.service_request_id for update;
    if not found then raise exception 'service_request_not_found' using errcode='P0002'; end if;
    update public.candidate_service_requests
    set payment_status=p_decision,
        request_status=case when p_decision='confirmed' then 'in_review' else request_status end,
        details=case when p_decision='rejected' then coalesce(details,'{}'::jsonb)||jsonb_build_object('payment_rejection_reason',left(coalesce(p_reason,''),500)) else details end,
        updated_at=clock_timestamp()
    where id=v_old.service_request_id;
    insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data)
    values('candidate_service_requests',v_old.service_request_id::text,'payment_'||p_decision,p_admin_id,to_jsonb(v_request_old),
      (select to_jsonb(r) from public.candidate_service_requests r where r.id=v_old.service_request_id));
  end if;
  return true;
end;
$function$;
revoke all on function public.admin_verify_payment(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_verify_payment(uuid,text,text,uuid) to service_role;


-- Administration des demandes d'Auscultation.
alter table public.diagnostic_requests add column if not exists admin_note text;
create or replace function public.admin_update_diagnostic_request(p_diagnostic_request_id uuid,p_request_status text,p_admin_note text,p_admin_id uuid)
returns boolean language plpgsql security definer set search_path='' as $function$
declare v_old jsonb;v_new jsonb;
begin
  if p_admin_id is null or not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if p_request_status not in ('received','in_review','completed','cancelled') then raise exception 'invalid_diagnostic_request_status' using errcode='22023'; end if;
  select to_jsonb(d) into v_old from public.diagnostic_requests d where d.id=p_diagnostic_request_id for update;
  if not found then raise exception 'diagnostic_request_not_found' using errcode='P0002'; end if;
  update public.diagnostic_requests set request_status=p_request_status,admin_note=nullif(left(btrim(coalesce(p_admin_note,'')),1000),''),updated_at=clock_timestamp() where id=p_diagnostic_request_id;
  select to_jsonb(d) into v_new from public.diagnostic_requests d where d.id=p_diagnostic_request_id;
  insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data) values('diagnostic_requests',p_diagnostic_request_id::text,'status_'||p_request_status,p_admin_id,v_old,v_new);
  return true;
end;$function$;
revoke all on function public.admin_update_diagnostic_request(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_update_diagnostic_request(uuid,text,text,uuid) to service_role;
