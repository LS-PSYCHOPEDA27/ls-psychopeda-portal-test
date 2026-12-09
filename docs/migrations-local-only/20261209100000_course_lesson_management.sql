-- À EXAMINER ET À AUTORISER AVANT APPLICATION.
-- Gestion des cours et leçons LS-PSYCHOPEDA avec accès candidat filtré par RLS.

alter table public.courses add column if not exists subject text not null default 'logique';
alter table public.courses add column if not exists formation text;
alter table public.documents add column if not exists course_id uuid references public.courses(id) on delete set null;
create index if not exists documents_course_id_idx on public.documents(course_id) where course_id is not null;
alter table public.courses add column if not exists sort_order integer not null default 0;
alter table public.courses drop constraint if exists courses_subject_check;
alter table public.courses add constraint courses_subject_check
  check(subject in ('logique','sgfp','psychopedagogie','opaj','culture_generale'));

drop index if exists public.courses_subject_title_key;
create unique index if not exists courses_subject_formation_title_key on public.courses(subject,formation,title) where formation is not null;

create or replace function private.candidate_access_level_for_formation(p_formation text)
returns text language plpgsql stable security definer set search_path='' as $function$
declare v_role text;v_mode text;v_level integer;
begin
  if (select auth.uid()) is null or p_formation is null then return 'none'; end if;
  select role,access_mode into v_role,v_mode from public.profiles where id=(select auth.uid());
  if coalesce(v_role,'')<>'candidate' or coalesce(v_mode,'veille')<>'active' then return 'none'; end if;
  select coalesce(max(case when coalesce(paid.total_paid,0)>=i.tuition_due then 2 when coalesce(paid.total_paid,0)>=ceil(i.tuition_due/2.0) then 1 else 0 end),0)
    into v_level
  from public.inscriptions i
  left join lateral (
    select sum(p.amount) as total_paid from public.payments p
    where p.inscription_id=i.id and p.user_id=(select auth.uid()) and p.status='confirmed' and p.payment_type in ('tuition','scolarite')
  ) paid on true
  where i.user_id=(select auth.uid()) and i.status='approved'
    and (coalesce(i.registration_fee,0)=0 or exists(select 1 from public.payments rp where rp.inscription_id=i.id and rp.user_id=(select auth.uid()) and rp.payment_type='inscription' and rp.status='confirmed'))
    and lower(btrim(i.formation))=lower(btrim(p_formation)) and coalesce(i.tuition_due,0)>0;
  return case when v_level>=2 then 'full' when v_level=1 then 'partial' else 'none' end;
end;$function$;
revoke all on function private.candidate_access_level_for_formation(text) from public,anon;
grant execute on function private.candidate_access_level_for_formation(text) to authenticated;

create table if not exists public.lessons(
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check(char_length(btrim(title)) between 3 and 180),
  body_md text not null check(char_length(btrim(body_md)) between 3 and 30000),
  position integer not null default 0 check(position >= 0),
  access_level text not null default 'full' check(access_level in ('free','partial','full')),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lessons_course_position_idx on public.lessons(course_id,position,created_at);
alter table public.lessons enable row level security;
grant select on public.lessons to authenticated,service_role;

drop policy if exists courses_select_published_by_access on public.courses;
drop policy if exists courses_admin_read on public.courses;
create policy courses_admin_read on public.courses for select to authenticated using((select private.is_admin()));
create policy courses_select_published_by_formation on public.courses for select to authenticated using(
  is_published and formation is not null and (select private.candidate_is_active())
  and (
    (access_level='free' and exists(select 1 from public.inscriptions i where i.user_id=(select auth.uid()) and i.status='approved' and (coalesce(i.registration_fee,0)=0 or exists(select 1 from public.payments rp where rp.inscription_id=i.id and rp.user_id=(select auth.uid()) and rp.payment_type='inscription' and rp.status='confirmed')) and lower(btrim(i.formation))=lower(btrim(courses.formation))))
    or (access_level='partial' and (select private.candidate_access_level_for_formation(formation)) in ('partial','full'))
    or (access_level='full' and (select private.candidate_access_level_for_formation(formation))='full')
  )
);
drop policy if exists lessons_admin_read on public.lessons;
create policy lessons_admin_read on public.lessons for select to authenticated using((select private.is_admin()));
drop policy if exists lessons_candidate_read on public.lessons;
create policy lessons_candidate_read on public.lessons for select to authenticated using(
  is_published and (select private.candidate_is_active())
  and exists(select 1 from public.courses c where c.id=lessons.course_id and c.is_published and c.formation is not null
    and ((lessons.access_level='free' and exists(select 1 from public.inscriptions i where i.user_id=(select auth.uid()) and i.status='approved' and (coalesce(i.registration_fee,0)=0 or exists(select 1 from public.payments rp where rp.inscription_id=i.id and rp.user_id=(select auth.uid()) and rp.payment_type='inscription' and rp.status='confirmed')) and lower(btrim(i.formation))=lower(btrim(c.formation))))
      or (lessons.access_level='partial' and (select private.candidate_access_level_for_formation(c.formation)) in ('partial','full'))
      or (lessons.access_level='full' and (select private.candidate_access_level_for_formation(c.formation))='full')))
);

-- Les documents pédagogiques doivent être rattachés à un cours pour hériter de ses droits de formation.
-- Les documents généraux sans cours restent accessibles seulement s'ils sont explicitement gratuits.
drop policy if exists documents_select_by_access on public.documents;
create policy documents_select_by_access on public.documents for select to authenticated using(
  (select private.is_admin())
  or (
    (select private.candidate_is_active())
    and (
      (is_premium=true and (select private.candidate_has_premium_access(id)))
      or (is_premium=false and course_id is not null and exists(select 1 from public.courses c where c.id=documents.course_id and c.is_published and c.formation is not null
        and ((documents.access_level='free' and exists(select 1 from public.inscriptions i where i.user_id=(select auth.uid()) and i.status='approved' and (coalesce(i.registration_fee,0)=0 or exists(select 1 from public.payments rp where rp.inscription_id=i.id and rp.user_id=(select auth.uid()) and rp.payment_type='inscription' and rp.status='confirmed')) and lower(btrim(i.formation))=lower(btrim(c.formation))))
          or (documents.access_level='partial' and (select private.candidate_access_level_for_formation(c.formation)) in ('partial','full'))
          or (documents.access_level='full' and (select private.candidate_access_level_for_formation(c.formation))='full'))))
      or (is_premium=false and course_id is null and documents.access_level='free' and exists(select 1 from public.inscriptions i where i.user_id=(select auth.uid()) and i.status='approved' and (coalesce(i.registration_fee,0)=0 or exists(select 1 from public.payments rp where rp.inscription_id=i.id and rp.user_id=(select auth.uid()) and rp.payment_type='inscription' and rp.status='confirmed'))))
    )
  )
);

drop function if exists public.admin_upsert_course(uuid,text,text,text,text,boolean,integer,uuid);

create or replace function public.admin_upsert_course(
  p_course_id uuid,p_subject text,p_formation text,p_title text,p_description text,p_access_level text,p_is_published boolean,p_sort_order integer,p_admin_id uuid
) returns uuid language plpgsql security definer set search_path='' as $function$
declare v_id uuid;v_old jsonb;v_new jsonb;
begin
  if p_admin_id is null or not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if p_subject not in ('logique','sgfp','psychopedagogie','opaj','culture_generale') or char_length(btrim(coalesce(p_formation,''))) not between 2 and 160 or char_length(btrim(coalesce(p_title,''))) not between 3 and 180 or p_access_level not in ('free','partial','full') then raise exception 'invalid_course' using errcode='22023'; end if;
  if p_course_id is null then
    insert into public.courses(subject,formation,title,description,access_level,is_published,sort_order)
    values(p_subject,left(btrim(p_formation),160),left(btrim(p_title),180),nullif(btrim(coalesce(p_description,'')),''),p_access_level,coalesce(p_is_published,false),greatest(0,coalesce(p_sort_order,0))) returning id into v_id;
    select to_jsonb(c) into v_new from public.courses c where c.id=v_id;
    insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data) values('courses',v_id::text,'created',p_admin_id,null,v_new);
  else
    select to_jsonb(c) into v_old from public.courses c where c.id=p_course_id for update;
    if not found then raise exception 'course_not_found' using errcode='P0002'; end if;
    update public.courses set subject=p_subject,formation=left(btrim(p_formation),160),title=left(btrim(p_title),180),description=nullif(btrim(coalesce(p_description,'')),''),access_level=p_access_level,is_published=coalesce(p_is_published,false),sort_order=greatest(0,coalesce(p_sort_order,0)) where id=p_course_id returning id into v_id;
    select to_jsonb(c) into v_new from public.courses c where c.id=v_id;
    insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data) values('courses',v_id::text,'updated',p_admin_id,v_old,v_new);
  end if;return v_id;
end;$function$;
revoke all on function public.admin_upsert_course(uuid,text,text,text,text,text,boolean,integer,uuid) from public,anon,authenticated;
grant execute on function public.admin_upsert_course(uuid,text,text,text,text,text,boolean,integer,uuid) to service_role;

create or replace function public.admin_upsert_lesson(
  p_lesson_id uuid,p_course_id uuid,p_title text,p_body_md text,p_position integer,p_access_level text,p_is_published boolean,p_admin_id uuid
) returns uuid language plpgsql security definer set search_path='' as $function$
declare v_id uuid;v_old jsonb;v_new jsonb;
begin
  if p_admin_id is null or not exists(select 1 from public.profiles where id=p_admin_id and role='admin') then raise exception 'admin_required' using errcode='42501'; end if;
  if not exists(select 1 from public.courses where id=p_course_id) or char_length(btrim(coalesce(p_title,''))) not between 3 and 180 or char_length(btrim(coalesce(p_body_md,''))) not between 3 and 30000 or p_access_level not in ('free','partial','full') or coalesce(p_position,0)<0 then raise exception 'invalid_lesson' using errcode='22023'; end if;
  if p_lesson_id is null then
    insert into public.lessons(course_id,title,body_md,position,access_level,is_published) values(p_course_id,left(btrim(p_title),180),btrim(p_body_md),p_position,p_access_level,coalesce(p_is_published,false)) returning id into v_id;
    select to_jsonb(l) into v_new from public.lessons l where l.id=v_id;
    insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data) values('lessons',v_id::text,'created',p_admin_id,null,v_new);
  else
    select to_jsonb(l) into v_old from public.lessons l where l.id=p_lesson_id for update;
    if not found then raise exception 'lesson_not_found' using errcode='P0002'; end if;
    update public.lessons set course_id=p_course_id,title=left(btrim(p_title),180),body_md=btrim(p_body_md),position=p_position,access_level=p_access_level,is_published=coalesce(p_is_published,false),updated_at=clock_timestamp() where id=p_lesson_id returning id into v_id;
    select to_jsonb(l) into v_new from public.lessons l where l.id=v_id;
    insert into public.admin_audit_log(table_name,record_id,action,actor_user_id,old_data,new_data) values('lessons',v_id::text,'updated',p_admin_id,v_old,v_new);
  end if;return v_id;
end;$function$;
revoke all on function public.admin_upsert_lesson(uuid,uuid,text,text,integer,text,boolean,uuid) from public,anon,authenticated;
grant execute on function public.admin_upsert_lesson(uuid,uuid,text,text,integer,text,boolean,uuid) to service_role;
