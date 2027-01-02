-- Corrige le contrat TEST : finance_agent est un rôle additionnel,
-- tandis que profiles.role conserve candidate/admin comme rôle principal.
-- Les valeurs existantes ont été contrôlées ; aucune ligne n'est modifiée.
alter table public.profiles
  drop constraint if exists profiles_roles_valid_check;

alter table public.profiles
  add constraint profiles_roles_valid_check
  check (
    cardinality(roles) > 0
    and roles <@ array['candidate','admin','finance_agent']::text[]
    and role = any(roles)
  ) not valid;

alter table public.profiles
  validate constraint profiles_roles_valid_check;
