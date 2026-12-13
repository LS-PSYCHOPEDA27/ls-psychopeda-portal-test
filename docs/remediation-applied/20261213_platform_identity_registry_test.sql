-- TEST snapshot: institutional auth row exists from an earlier mistaken test signup;
-- owner/admin/candidate account was not yet present in TEST at capture time.
-- Applied on 2026-12-13 to TEST and PRODUCTION.
-- Private governance registry; not exposed through the Supabase Data API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists private.platform_identity_registry (
  email text primary key,
  identity_kind text not null check (identity_kind in ('institutional_site_account','owner_admin_candidate')),
  is_site_owner boolean not null default false,
  is_admin boolean not null default false,
  is_candidate boolean not null default false,
  auth_user_present_at_2026_12_13 boolean not null,
  operational_note text not null,
  updated_at timestamptz not null default now(),
  constraint platform_identity_registry_email_lower check (email = lower(btrim(email)))
);

alter table private.platform_identity_registry enable row level security;
revoke all on private.platform_identity_registry from public, anon, authenticated;
grant all on private.platform_identity_registry to service_role;

insert into private.platform_identity_registry
(email,identity_kind,is_site_owner,is_admin,is_candidate,auth_user_present_at_2026_12_13,operational_note,updated_at)
values
('lspsychopeda.contact@gmail.com','institutional_site_account',false,false,false,true,'Compte officiel institutionnel ; ne pas traiter comme compte candidat. Une ancienne ligne Auth/profiles existe avec le rôle technique candidate et doit rester hors recette candidat jusqu’à remédiation sûre.',now()),
('agnimeladouaikpajb8@gmail.com','owner_admin_candidate',true,true,true,false,'Compte du propriétaire, administrateur principal et également compte candidat ; absent de Auth TEST lors du contrôle.',now())
on conflict (email) do update set identity_kind=excluded.identity_kind,is_site_owner=excluded.is_site_owner,is_admin=excluded.is_admin,is_candidate=excluded.is_candidate,auth_user_present_at_2026_12_13=excluded.auth_user_present_at_2026_12_13,operational_note=excluded.operational_note,updated_at=now();
