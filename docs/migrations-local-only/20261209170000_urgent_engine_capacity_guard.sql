-- Empêche de réduire une capacité sous les places déjà attribuées.
create or replace function public.admin_upsert_urgent_engine_campaign(
  p_campaign_id uuid,p_campaign_code text,p_title text,p_capacity integer,p_is_active boolean,p_starts_at timestamptz,p_ends_at timestamptz,p_admin_id uuid
) returns uuid language plpgsql security definer set search_path='' as $function$
declare v_id uuid; v_allocated integer;
begin
  if p_admin_id is null or not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_campaign_code,''))) not between 3 and 80 or char_length(btrim(coalesce(p_title,''))) not between 3 and 180
    or p_capacity not between 1 and 15 or p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at then raise exception 'invalid_urgent_campaign' using errcode='22023'; end if;
  if p_campaign_id is null then
    insert into public.urgent_engine_campaigns(campaign_code,title,capacity,is_active,starts_at,ends_at)
    values(left(btrim(p_campaign_code),80),left(btrim(p_title),180),p_capacity,coalesce(p_is_active,false),p_starts_at,p_ends_at) returning id into v_id;
  else
    perform 1 from public.urgent_engine_campaigns where id=p_campaign_id for update;
    if not found then raise exception 'urgent_campaign_not_found' using errcode='P0002'; end if;
    select count(*) into v_allocated from public.urgent_engine_reservations where campaign_id=p_campaign_id and reservation_status in ('reserved','fulfilled');
    if v_allocated>p_capacity or exists(select 1 from public.urgent_engine_reservations where campaign_id=p_campaign_id and reservation_status in ('reserved','fulfilled') and slot_number>p_capacity) then
      raise exception 'capacity_below_allocated_slots' using errcode='55000';
    end if;
    update public.urgent_engine_campaigns set campaign_code=left(btrim(p_campaign_code),80),title=left(btrim(p_title),180),capacity=p_capacity,is_active=coalesce(p_is_active,false),starts_at=p_starts_at,ends_at=p_ends_at where id=p_campaign_id returning id into v_id;
  end if;
  insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,new_data)
  values('urgent_engine_campaigns',v_id::text,case when p_campaign_id is null then 'created' else 'updated' end,p_admin_id,(select to_jsonb(c) from public.urgent_engine_campaigns c where c.id=v_id));
  return v_id;
end;$function$;
revoke all on function public.admin_upsert_urgent_engine_campaign(uuid,text,text,integer,boolean,timestamptz,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.admin_upsert_urgent_engine_campaign(uuid,text,text,integer,boolean,timestamptz,timestamptz,uuid) to service_role;
