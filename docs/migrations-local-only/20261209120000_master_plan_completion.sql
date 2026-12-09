-- LS-PSYCHOPEDA — compléments du plan maître (environnement TEST uniquement).
-- Les offres vidéo, l'assistance et les devoirs restent non publiés par défaut.
-- Les règles métier non arbitrées (remboursements, critères Moteur d'urgence,
-- conservation, délais et notation) ne sont pas inventées ici.

-- 1) Provenance : première et dernière source, sans écraser l'historique brut.
alter table public.candidate_service_requests
  add column if not exists lead_source_first text,
  add column if not exists lead_source_last text,
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists campaign_code text;

alter table public.inscriptions
  add column if not exists lead_source_first text,
  add column if not exists lead_source_last text,
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists campaign_code text;

create table if not exists public.prospect_attribution_events (
  id uuid primary key default gen_random_uuid(),
  phone text,
  source text not null check (source in ('FACEBOOK','YOUTUBE','WHATSAPP','SMS','EMAIL','SITE_WEB','PARRAINAGE','AUTRE','NON_IDENTIFIE')),
  source_detail text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  campaign_code text,
  captured_from text not null check (captured_from in ('registration','diagnostic','service','manual','unknown')),
  consent_contact boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists prospect_attribution_source_date_idx on public.prospect_attribution_events(source,created_at desc);
create index if not exists prospect_attribution_campaign_idx on public.prospect_attribution_events(campaign_code,created_at desc) where campaign_code is not null;
alter table public.prospect_attribution_events enable row level security;
revoke all on public.prospect_attribution_events from public,anon,authenticated;
grant all on public.prospect_attribution_events to service_role;

-- 2) Assistance : accès privé par propriétaire et journal des échanges.
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid not null references auth.users(id) on delete restrict,
  category text not null check (category in ('compte_otp','inscription','paiement','acces_cours','document','service','technique','autre')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  subject text not null check (char_length(btrim(subject)) between 4 and 180),
  status text not null default 'received' check (status in ('received','in_progress','waiting_candidate','resolved','closed')),
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists support_tickets_user_date_idx on public.support_tickets(user_id,created_at desc);
create index if not exists support_tickets_status_date_idx on public.support_tickets(status,created_at desc);

create table if not exists public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete restrict,
  sender_role text not null check (sender_role in ('candidate','admin')),
  message text not null check (char_length(btrim(message)) between 1 and 5000),
  attachment_path text,
  created_at timestamptz not null default now()
);
create index if not exists support_ticket_messages_ticket_date_idx on public.support_ticket_messages(ticket_id,created_at);

alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;
revoke all on public.support_tickets, public.support_ticket_messages from public,anon;
grant select,insert,update on public.support_tickets to authenticated;
grant select,insert on public.support_ticket_messages to authenticated;
grant all on public.support_tickets, public.support_ticket_messages to service_role;
create policy support_ticket_candidate_read on public.support_tickets for select to authenticated
  using (user_id=(select auth.uid()) or (select private.is_admin()));
create policy support_ticket_candidate_insert on public.support_tickets for insert to authenticated
  with check (user_id=(select auth.uid()) and status='received' and assigned_to is null);
create policy support_ticket_candidate_update on public.support_tickets for update to authenticated
  using (user_id=(select auth.uid()) and status in ('received','waiting_candidate'))
  with check (user_id=(select auth.uid()) and status in ('received','waiting_candidate'));
create policy support_ticket_message_read on public.support_ticket_messages for select to authenticated
  using (exists(select 1 from public.support_tickets t where t.id=ticket_id and (t.user_id=(select auth.uid()) or (select private.is_admin()))));
create policy support_ticket_candidate_reply on public.support_ticket_messages for insert to authenticated
  with check (sender_id=(select auth.uid()) and sender_role='candidate' and exists(
    select 1 from public.support_tickets t where t.id=ticket_id and t.user_id=(select auth.uid()) and t.status in ('received','waiting_candidate','in_progress')));

-- 3) Vidéothèque : catalogue inactif par défaut, lecture soumise aux droits.
create table if not exists public.video_library (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 180),
  description text,
  subject text not null check (subject in ('logique','sgfp','psychopedagogie','opaj','culture_generale')),
  formation text,
  content_type text not null check (content_type in ('cours','correction','methodologie','evaluation','rattrapage')),
  provider text not null default 'unconfigured' check (provider in ('unconfigured','self_hosted','youtube_unlisted','vimeo','other')),
  playback_url text,
  thumbnail_path text,
  access_level text not null default 'full' check (access_level in ('free','partial','full')),
  is_published boolean not null default false,
  position integer not null default 0 check (position>=0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (playback_url is null or playback_url ~ '^https://')
);
create index if not exists video_library_catalog_idx on public.video_library(is_published,subject,formation,position);
alter table public.video_library enable row level security;
revoke all on public.video_library from public,anon;
grant select on public.video_library to anon,authenticated;
grant all on public.video_library to service_role;
create policy video_library_public_free on public.video_library for select to anon
  using (is_published and access_level='free' and playback_url is not null and provider<>'unconfigured');
create policy video_library_candidate_access on public.video_library for select to authenticated
  using (is_published and playback_url is not null and provider<>'unconfigured' and (
    access_level='free' or (formation is not null and (select private.candidate_is_active()) and (
      (access_level='partial' and (select private.candidate_access_level_for_formation(formation)) in ('partial','full'))
      or (access_level='full' and (select private.candidate_access_level_for_formation(formation))='full')
    ))
  ));
create policy video_library_admin_read on public.video_library for select to authenticated using ((select private.is_admin()));

-- 4) Devoirs et évaluations : module en attente d'arbitrages pédagogiques.
create table if not exists public.homework_assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 180),
  instructions text not null check (char_length(btrim(instructions)) between 3 and 12000),
  subject text not null check (subject in ('logique','sgfp','psychopedagogie','opaj','culture_generale')),
  formation text not null,
  assignment_type text not null check (assignment_type in ('devoir','evaluation','examen_blanc','positionnement')),
  due_at timestamptz,
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.homework_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.homework_assignments(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  submission_text text,
  attachment_path text,
  status text not null default 'submitted' check (status in ('submitted','received','in_correction','returned')),
  grade numeric(5,2),
  feedback text,
  submitted_at timestamptz not null default now(),
  returned_at timestamptz,
  unique(assignment_id,user_id),
  check (submission_text is not null or attachment_path is not null),
  check (grade is null or grade between 0 and 20)
);
create index if not exists homework_assignments_catalog_idx on public.homework_assignments(is_published,formation,due_at);
create index if not exists homework_submissions_user_idx on public.homework_submissions(user_id,submitted_at desc);
alter table public.homework_assignments enable row level security;
alter table public.homework_submissions enable row level security;
revoke all on public.homework_assignments,public.homework_submissions from public,anon;
grant select on public.homework_assignments to authenticated;
grant select,insert on public.homework_submissions to authenticated;
grant all on public.homework_assignments,public.homework_submissions to service_role;
create policy homework_assignment_candidate_read on public.homework_assignments for select to authenticated
  using (is_published and (select private.candidate_is_active()) and (select private.candidate_access_level_for_formation(formation)) in ('partial','full'));
create policy homework_assignment_admin_read on public.homework_assignments for select to authenticated using ((select private.is_admin()));
create policy homework_submission_candidate_read on public.homework_submissions for select to authenticated
  using (user_id=(select auth.uid()) or (select private.is_admin()));
create policy homework_submission_candidate_insert on public.homework_submissions for insert to authenticated
  with check (user_id=(select auth.uid()) and exists(select 1 from public.homework_assignments a where a.id=assignment_id and a.is_published and a.due_at is not null and a.due_at>=now()));

-- 5) Réservation Moteur d'urgence : désactivée jusqu'à décision sur l'éligibilité et la période.
create table if not exists public.urgent_engine_campaigns (
  id uuid primary key default gen_random_uuid(),
  campaign_code text not null unique,
  title text not null,
  capacity integer not null default 15 check (capacity between 1 and 15),
  is_active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  eligibility_mode text not null default 'manual_admin_review' check (eligibility_mode='manual_admin_review'),
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at>starts_at)
);
create table if not exists public.urgent_engine_reservations (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.urgent_engine_campaigns(id) on delete restrict,
  service_request_id uuid not null unique references public.candidate_service_requests(id) on delete restrict,
  eligibility_status text not null default 'pending' check (eligibility_status in ('pending','approved','rejected')),
  reservation_status text not null default 'pending' check (reservation_status in ('pending','reserved','cancelled','fulfilled')),
  slot_number integer,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(campaign_id,slot_number)
);
create index if not exists urgent_engine_reservations_campaign_idx on public.urgent_engine_reservations(campaign_id,reservation_status);
alter table public.urgent_engine_campaigns enable row level security;
alter table public.urgent_engine_reservations enable row level security;
revoke all on public.urgent_engine_campaigns,public.urgent_engine_reservations from public,anon,authenticated;
grant all on public.urgent_engine_campaigns,public.urgent_engine_reservations to service_role;

-- 6) Remboursements/annulations : registre de demandes uniquement, aucun remboursement automatique.
create table if not exists public.payment_adjustment_requests (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete restrict,
  requested_by uuid references auth.users(id) on delete set null,
  adjustment_type text not null check (adjustment_type in ('refund','cancellation','dispute','duplicate_review','amount_correction')),
  amount integer check (amount is null or amount>0),
  reason text not null check (char_length(btrim(reason)) between 5 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected','processed')),
  decision_note text,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_adjustment_requests_status_idx on public.payment_adjustment_requests(status,created_at desc);
alter table public.payment_adjustment_requests enable row level security;
revoke all on public.payment_adjustment_requests from public,anon,authenticated;
grant all on public.payment_adjustment_requests to service_role;

-- 7) Champs de remise de livrable : la clôture métier reste pilotée par le serveur.
alter table public.candidate_service_requests
  add column if not exists deliverable_status text not null default 'not_started' check (deliverable_status in ('not_started','in_preparation','ready','delivered')),
  add column if not exists deliverable_note text,
  add column if not exists deliverable_document_id uuid references public.documents(id) on delete set null,
  add column if not exists delivered_at timestamptz,
  add column if not exists delivered_by uuid references auth.users(id) on delete set null,
  add column if not exists lead_source_detail text;

-- Aucun RLS public supplémentaire n'est accordé aux tables sensibles ci-dessus.
