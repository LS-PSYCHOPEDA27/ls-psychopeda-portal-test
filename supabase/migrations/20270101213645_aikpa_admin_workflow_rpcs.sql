-- LS-PSYCHOPEDA TEST
-- AÏKPA admin workflow RPCs: human review and guarded publication.
-- Source-only preparation: do not apply until reviewed and explicitly approved.
begin;

create unique index if not exists info_publications_article_unique
  on public.info_publications(article_id);

create or replace function public.admin_review_info_article(
  p_article_id uuid,
  p_admin_id uuid,
  p_decision text,
  p_comment text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_previous text;
  v_next text;
  v_review_id uuid;
begin
  if p_admin_id is null
     or not private.has_profile_role(p_admin_id, 'admin') then
    raise insufficient_privilege using message = 'admin_required';
  end if;

  if p_decision is null or p_decision not in ('verified','correction_requested','validated','rejected') then
    raise exception 'invalid_decision';
  end if;

  if p_decision = 'rejected'
     and char_length(btrim(coalesce(p_comment,''))) < 5 then
    raise exception 'rejection_reason_required';
  end if;

  select a.status
    into v_previous
    from public.info_articles a
   where a.id = p_article_id
   for update;

  if not found then
    raise exception 'article_not_found';
  end if;

  if v_previous in ('published','expired') then
    raise exception 'article_not_reviewable';
  end if;

  if p_decision = 'verified' then
    if v_previous not in ('collected','to_verify') then
      raise exception 'invalid_transition';
    end if;
    v_next := 'pending_validation';
  elsif p_decision = 'correction_requested' then
    if v_previous not in ('collected','to_verify','pending_validation','validated') then
      raise exception 'invalid_transition';
    end if;
    v_next := 'to_verify';
  elsif p_decision = 'validated' then
    if v_previous <> 'pending_validation' then
      raise exception 'article_must_be_pending_validation';
    end if;
    v_next := 'validated';
  else
    if v_previous not in ('collected','to_verify','pending_validation','validated') then
      raise exception 'invalid_transition';
    end if;
    v_next := 'rejected';
  end if;

  update public.info_articles
     set status = v_next,
         verified_at = case when p_decision in ('verified','validated') then now() else verified_at end,
         updated_at = now()
   where id = p_article_id;

  insert into public.info_reviews(
    article_id, reviewer_id, decision, previous_status, new_status, comment
  ) values (
    p_article_id, p_admin_id, p_decision, v_previous, v_next,
    nullif(btrim(coalesce(p_comment,'')), '')
  )
  returning id into v_review_id;

  return v_review_id;
end;
$$;

create or replace function public.admin_publish_info_article(
  p_article_id uuid,
  p_admin_id uuid,
  p_audience text default 'all',
  p_publish_at timestamptz default now(),
  p_expires_at timestamptz default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_article public.info_articles%rowtype;
  v_last_decision text;
  v_source_trust text;
  v_source_active boolean;
  v_announcement_id uuid;
  v_body text;
begin
  if p_admin_id is null
     or not private.has_profile_role(p_admin_id, 'admin') then
    raise insufficient_privilege using message = 'admin_required';
  end if;

  if p_audience is null or p_audience not in ('all','candidates') then
    raise exception 'invalid_audience';
  end if;

  if p_publish_at is null
     or (p_expires_at is not null and p_expires_at <= p_publish_at) then
    raise exception 'invalid_publication_dates';
  end if;

  select *
    into v_article
    from public.info_articles
   where id = p_article_id
   for update;

  if not found then
    raise exception 'article_not_found';
  end if;

  if v_article.status <> 'validated' then
    raise exception 'human_validation_required';
  end if;

  select r.decision
    into v_last_decision
    from public.info_reviews r
   where r.article_id = p_article_id
   order by r.created_at desc, r.id desc
   limit 1;

  if v_last_decision is distinct from 'validated' then
    raise exception 'latest_review_not_validated';
  end if;

  if exists (
    select 1 from public.info_publications p
     where p.article_id = p_article_id
  ) then
    raise exception 'article_already_published';
  end if;

  if v_article.source_id is null then
    raise exception 'source_reference_required';
  end if;

  select s.trust_level, s.is_active
    into v_source_trust, v_source_active
    from public.info_sources s
   where s.id = v_article.source_id;

  if not found or v_source_active is distinct from true
     or v_source_trust not in ('official','verified') then
    raise exception 'source_not_verified';
  end if;

  v_body := coalesce(
    nullif(btrim(coalesce(v_article.summary,'')), ''),
    nullif(btrim(coalesce(v_article.content,'')), '')
  );

  if v_body is null or char_length(v_body) < 3 then
    raise exception 'article_content_required';
  end if;

  -- Existing announcement RPC independently checks the admin role.
  select public.admin_upsert_announcement(
    null,
    v_article.title,
    v_body,
    p_audience,
    true,
    p_publish_at,
    p_expires_at,
    p_admin_id
  ) into v_announcement_id;

  insert into public.info_publications(
    article_id, announcement_id, published_by, published_at, status
  ) values (
    p_article_id, v_announcement_id, p_admin_id, now(), 'published'
  );

  update public.info_articles
     set status = 'published', updated_at = now()
   where id = p_article_id;

  return v_announcement_id;
end;
$$;

revoke all on function public.admin_review_info_article(uuid,uuid,text,text)
  from public, anon, authenticated;
revoke all on function public.admin_publish_info_article(uuid,uuid,text,timestamptz,timestamptz)
  from public, anon, authenticated;

grant execute on function public.admin_review_info_article(uuid,uuid,text,text)
  to service_role;
grant execute on function public.admin_publish_info_article(uuid,uuid,text,timestamptz,timestamptz)
  to service_role;

commit;
