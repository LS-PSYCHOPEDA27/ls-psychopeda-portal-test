-- À EXAMINER ET À AUTORISER AVANT APPLICATION.
-- Ajoute le service Moteur d'urgence au registre de demandes et le module Annonces.

alter table public.candidate_service_requests
  drop constraint if exists candidate_service_requests_service_type_check;
alter table public.candidate_service_requests
  add constraint candidate_service_requests_service_type_check
  check (service_type = any (array['registration','diagnostic','plan_cadenas','premium_guide','moteur_urgence']));

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 180),
  body text not null check (char_length(btrim(body)) between 3 and 8000),
  audience text not null default 'all' check (audience in ('all','candidates')),
  is_published boolean not null default false,
  publish_at timestamptz not null default now(),
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or expires_at > publish_at)
);

alter table public.announcements enable row level security;
grant select on public.announcements to anon,authenticated,service_role;
drop policy if exists announcements_public_read on public.announcements;
create policy announcements_public_read on public.announcements
for select to anon, authenticated
using (is_published and audience='all' and publish_at <= now() and (expires_at is null or expires_at > now()));
drop policy if exists announcements_candidate_read on public.announcements;
create policy announcements_candidate_read on public.announcements
for select to authenticated
using (is_published and audience='candidates' and publish_at <= now() and (expires_at is null or expires_at > now()) and (select private.candidate_is_active()));
drop policy if exists announcements_admin_read on public.announcements;
create policy announcements_admin_read on public.announcements
for select to authenticated using ((select private.is_admin()));

create or replace function public.admin_upsert_announcement(
  p_announcement_id uuid,
  p_title text,
  p_body text,
  p_audience text,
  p_is_published boolean,
  p_publish_at timestamptz,
  p_expires_at timestamptz,
  p_admin_id uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_old jsonb;
  v_id uuid;
  v_new jsonb;
begin
  if p_admin_id is null or not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then
    raise exception 'admin_required' using errcode='42501';
  end if;
  if char_length(btrim(coalesce(p_title,''))) not between 3 and 180
     or char_length(btrim(coalesce(p_body,''))) not between 3 and 8000
     or p_audience not in ('all','candidates')
     or (p_expires_at is not null and p_publish_at is not null and p_expires_at <= p_publish_at) then
    raise exception 'invalid_announcement' using errcode='22023';
  end if;
  if p_announcement_id is null then
    insert into public.announcements(title,body,audience,is_published,publish_at,expires_at,created_by)
    values(left(btrim(p_title),180),btrim(p_body),p_audience,coalesce(p_is_published,false),coalesce(p_publish_at,now()),p_expires_at,p_admin_id)
    returning id into v_id;
    select to_jsonb(a) into v_new from public.announcements a where a.id=v_id;
    insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data)
    values('announcements',v_id::text,'created',p_admin_id,null,v_new);
  else
    select to_jsonb(a) into v_old from public.announcements a where a.id=p_announcement_id for update;
    if not found then raise exception 'announcement_not_found' using errcode='P0002'; end if;
    update public.announcements set title=left(btrim(p_title),180),body=btrim(p_body),audience=p_audience,
      is_published=coalesce(p_is_published,false),publish_at=coalesce(p_publish_at,now()),expires_at=p_expires_at,updated_at=clock_timestamp()
    where id=p_announcement_id returning id into v_id;
    select to_jsonb(a) into v_new from public.announcements a where a.id=v_id;
    insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data)
    values('announcements',v_id::text,'updated',p_admin_id,v_old,v_new);
  end if;
  return v_id;
end;
$function$;
revoke all on function public.admin_upsert_announcement(uuid,text,text,text,boolean,timestamptz,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.admin_upsert_announcement(uuid,text,text,text,boolean,timestamptz,timestamptz,uuid) to service_role;
