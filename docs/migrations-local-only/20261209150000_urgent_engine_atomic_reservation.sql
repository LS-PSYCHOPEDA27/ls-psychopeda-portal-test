-- Moteur d'urgence : campagne configurable, inactive par défaut, réservation atomique des places.
create or replace function public.admin_upsert_urgent_engine_campaign(
  p_campaign_id uuid,p_campaign_code text,p_title text,p_capacity integer,p_is_active boolean,p_starts_at timestamptz,p_ends_at timestamptz,p_admin_id uuid
) returns uuid language plpgsql security definer set search_path='' as $function$
declare v_id uuid;
begin
  if p_admin_id is null or not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_campaign_code,''))) not between 3 and 80 or char_length(btrim(coalesce(p_title,''))) not between 3 and 180
    or p_capacity not between 1 and 15 or p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at then raise exception 'invalid_urgent_campaign' using errcode='22023'; end if;
  if p_campaign_id is null then
    insert into public.urgent_engine_campaigns(campaign_code,title,capacity,is_active,starts_at,ends_at)
    values(left(btrim(p_campaign_code),80),left(btrim(p_title),180),p_capacity,coalesce(p_is_active,false),p_starts_at,p_ends_at) returning id into v_id;
  else
    update public.urgent_engine_campaigns set campaign_code=left(btrim(p_campaign_code),80),title=left(btrim(p_title),180),capacity=p_capacity,is_active=coalesce(p_is_active,false),starts_at=p_starts_at,ends_at=p_ends_at where id=p_campaign_id returning id into v_id;
    if v_id is null then raise exception 'urgent_campaign_not_found' using errcode='P0002'; end if;
  end if;
  insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,new_data)
  values('urgent_engine_campaigns',v_id::text,case when p_campaign_id is null then 'created' else 'updated' end,p_admin_id,(select to_jsonb(c) from public.urgent_engine_campaigns c where c.id=v_id));
  return v_id;
end;$function$;
revoke all on function public.admin_upsert_urgent_engine_campaign(uuid,text,text,integer,boolean,timestamptz,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.admin_upsert_urgent_engine_campaign(uuid,text,text,integer,boolean,timestamptz,timestamptz,uuid) to service_role;

create or replace function public.admin_review_urgent_engine_reservation(p_reservation_id uuid,p_decision text,p_admin_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare v_res public.urgent_engine_reservations%rowtype; v_campaign public.urgent_engine_campaigns%rowtype; v_slot integer;
begin
  if p_admin_id is null or not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'invalid_eligibility_decision' using errcode='22023'; end if;
  select * into v_res from public.urgent_engine_reservations where id=p_reservation_id for update;
  if not found then raise exception 'urgent_reservation_not_found' using errcode='P0002'; end if;
  select * into v_campaign from public.urgent_engine_campaigns where id=v_res.campaign_id for update;
  if p_decision='rejected' then
    update public.urgent_engine_reservations set eligibility_status='rejected',reservation_status='cancelled',slot_number=null,reviewed_by=p_admin_id,reviewed_at=clock_timestamp(),updated_at=clock_timestamp() where id=p_reservation_id;
  else
    if v_res.reservation_status in ('reserved','fulfilled') and v_res.slot_number is not null then return jsonb_build_object('ok',true,'status',v_res.reservation_status,'slot_number',v_res.slot_number,'idempotent',true); end if;
    if not v_campaign.is_active or v_campaign.starts_at>now() or v_campaign.ends_at<=now() then raise exception 'urgent_campaign_not_open' using errcode='55000'; end if;
    select gs.slot into v_slot from generate_series(1,v_campaign.capacity) as gs(slot)
    where not exists(select 1 from public.urgent_engine_reservations r where r.campaign_id=v_campaign.id and r.slot_number=gs.slot and r.reservation_status in ('reserved','fulfilled')) order by gs.slot limit 1;
    if v_slot is null then raise exception 'urgent_campaign_full' using errcode='55000'; end if;
    update public.urgent_engine_reservations set eligibility_status='approved',reservation_status='reserved',slot_number=v_slot,reviewed_by=p_admin_id,reviewed_at=clock_timestamp(),updated_at=clock_timestamp() where id=p_reservation_id;
  end if;
  insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data)
  values('urgent_engine_reservations',p_reservation_id::text,'eligibility_'||p_decision,p_admin_id,to_jsonb(v_res),(select to_jsonb(r) from public.urgent_engine_reservations r where r.id=p_reservation_id));
  select * into v_res from public.urgent_engine_reservations where id=p_reservation_id;
  return jsonb_build_object('ok',true,'status',v_res.reservation_status,'eligibility_status',v_res.eligibility_status,'slot_number',v_res.slot_number);
end;$function$;
revoke all on function public.admin_review_urgent_engine_reservation(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_review_urgent_engine_reservation(uuid,text,uuid) to service_role;
