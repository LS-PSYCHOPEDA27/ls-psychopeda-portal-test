-- LS-PSYCHOPEDA TEST
-- AÏKPA Information Center: private data model and access lockdown.
-- No public or authenticated direct access. Administrative access will be
-- implemented through separately reviewed Edge Functions.
begin;

create table public.info_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 180),
  category text not null check (category in (
    'cafop','infas','concours_directs','concours_professionnels','ls_psychopeda'
  )),
  source_type text not null check (source_type in ('institutional','internal','other')),
  url text,
  trust_level text not null default 'unverified'
    check (trust_level in ('official','verified','unverified')),
  is_active boolean not null default true,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.info_articles (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.info_sources(id) on delete restrict,
  category text not null check (category in (
    'cafop','infas','concours_directs','concours_professionnels','ls_psychopeda'
  )),
  title text not null check (char_length(btrim(title)) between 3 and 180),
  summary text check (summary is null or char_length(summary) <= 4000),
  content text check (content is null or char_length(content) <= 30000),
  source_url text,
  source_published_at timestamptz,
  collected_at timestamptz not null default now(),
  verified_at timestamptz,
  expires_at timestamptz,
  status text not null default 'collected'
    check (status in (
      'collected','to_verify','pending_validation','validated',
      'rejected','published','expired'
    )),
  confidence text not null default 'unverified'
    check (confidence in ('high','medium','low','unverified')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or source_published_at is null or expires_at >= source_published_at)
);

create table public.info_reviews (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.info_articles(id) on delete restrict,
  reviewer_id uuid references auth.users(id) on delete set null,
  decision text not null check (decision in (
    'verified','correction_requested','validated','rejected'
  )),
  previous_status text,
  new_status text,
  comment text check (comment is null or char_length(comment) <= 4000),
  created_at timestamptz not null default now(),
  check (decision <> 'rejected' or char_length(btrim(coalesce(comment,''))) >= 5)
);

create table public.info_publications (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.info_articles(id) on delete restrict,
  announcement_id uuid not null unique
    references public.announcements(id) on delete restrict,
  published_by uuid references auth.users(id) on delete set null,
  published_at timestamptz not null default now(),
  status text not null default 'published'
    check (status in ('published','withdrawn')),
  withdrawn_at timestamptz,
  check (
    (status = 'published' and withdrawn_at is null)
    or (status = 'withdrawn' and withdrawn_at is not null)
  )
);

create index info_articles_category_status_idx
  on public.info_articles(category, status, collected_at desc);
create index info_articles_source_id_idx
  on public.info_articles(source_id);
create index info_reviews_article_created_idx
  on public.info_reviews(article_id, created_at desc);
create index info_publications_article_idx
  on public.info_publications(article_id);

alter table public.info_sources enable row level security;
alter table public.info_articles enable row level security;
alter table public.info_reviews enable row level security;
alter table public.info_publications enable row level security;

-- Explicitly deny direct browser access. service_role is used only server-side.
revoke all on table public.info_sources from public, anon, authenticated;
revoke all on table public.info_articles from public, anon, authenticated;
revoke all on table public.info_reviews from public, anon, authenticated;
revoke all on table public.info_publications from public, anon, authenticated;

grant all on table public.info_sources to service_role;
grant all on table public.info_articles to service_role;
grant all on table public.info_reviews to service_role;
grant all on table public.info_publications to service_role;

commit;
