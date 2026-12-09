-- LS-PSYCHOPEDA 2027 — Espace candidat
-- PREPARATION UNIQUEMENT : ne pas exécuter en production sans revue et autorisation distincte.
-- Objectif : autoriser uniquement les dossiers prévalidés à créer un compte téléphone,
-- rattacher le dossier après confirmation SMS, puis attribuer un LSP27 atomiquement.

begin;

-- Un candidat connecté ne peut lire que son propre dossier de préinscription.
drop policy if exists candidate_pre_registrations_read_self on public.candidate_pre_registrations;
create policy candidate_pre_registrations_read_self
  on public.candidate_pre_registrations
  for select to authenticated
  using (auth_user_id = (select auth.uid()));

-- Garde côté base : même si le hook Auth n'est pas activé, une inscription
-- téléphone non prévalidée ne peut pas créer une ligne dans auth.users.
create or replace function public.guard_prevalidated_candidate_phone_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', '') <> 'phone' then
    return new;
  end if;

  if new.phone is null or new.phone !~ '^\+225[0-9]{10}$' then
    raise exception 'Inscription non autorisée. Contactez la Direction LS-PSYCHOPEDA.';
  end if;

  if not exists (
    select 1
    from public.candidate_pre_registrations c
    where c.phone = new.phone
      and c.registration_validation_status = 'prevalidated'
      and c.auth_user_id is null
  ) then
    raise exception 'Inscription non validée. Contactez la Direction LS-PSYCHOPEDA.';
  end if;

  return new;
end;
$function$;

revoke all on function public.guard_prevalidated_candidate_phone_signup() from public, anon, authenticated;
drop trigger if exists guard_prevalidated_candidate_phone_signup on auth.users;
create trigger guard_prevalidated_candidate_phone_signup
  before insert on auth.users
  for each row execute function public.guard_prevalidated_candidate_phone_signup();

-- Après confirmation effective du numéro par Supabase Auth, le dossier est réclamé
-- une seule fois et le code LSP27 est généré avec la séquence existante.
create or replace function public.claim_candidate_after_phone_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_full_name text;
  v_dossier_id uuid;
  v_candidate_code text;
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', '') <> 'phone'
     or old.phone_confirmed_at is not null
     or new.phone_confirmed_at is null then
    return new;
  end if;

  -- Idempotence : une confirmation répétée du même compte ne crée pas un second dossier.
  if exists (
    select 1 from public.candidate_pre_registrations c
    where c.auth_user_id = new.id and c.registration_validation_status = 'claimed'
  ) then
    return new;
  end if;

  select c.id, c.full_name
    into v_dossier_id, v_full_name
  from public.candidate_pre_registrations c
  where c.phone = new.phone
    and c.registration_validation_status = 'prevalidated'
    and c.auth_user_id is null
  for update;

  if v_dossier_id is null then
    raise exception 'Dossier candidat introuvable ou déjà utilisé. Contactez la Direction.';
  end if;

  update public.candidate_pre_registrations
     set auth_user_id = new.id,
         registration_validation_status = 'claimed',
         account_claimed_at = now(),
         updated_at = now()
   where id = v_dossier_id
     and registration_validation_status = 'prevalidated'
     and auth_user_id is null;

  if not found then
    raise exception 'Ce dossier candidat a déjà été associé à un compte.';
  end if;

  v_candidate_code := 'LSP27-' || lpad(nextval('public.lsp27_candidate_number_seq'::regclass)::text, 4, '0');

  -- Autorisation locale à cette transaction pour permettre au trigger de protection
  -- des profils d'accepter uniquement cette mise à jour interne du compte créé.
  perform set_config('app.candidate_claim_internal', 'on', true);

  update public.profiles
     set display_name = v_full_name,
         phone = new.phone,
         candidate_code = coalesce(nullif(candidate_code, ''), v_candidate_code)
   where id = new.id;

  if not found then
    raise exception 'Profil candidat impossible à initialiser.';
  end if;

  return new;
end;
$function$;

revoke all on function public.claim_candidate_after_phone_confirmation() from public, anon, authenticated;
drop trigger if exists claim_candidate_after_phone_confirmation on auth.users;
create trigger claim_candidate_after_phone_confirmation
  after update of phone_confirmed_at on auth.users
  for each row execute function public.claim_candidate_after_phone_confirmation();

-- Protection : téléphone de connexion et identifiant LSP27 ne sont jamais modifiables
-- par le candidat via l'API publique. La fonction de rattachement utilise un drapeau
-- transactionnel interne défini ci-dessus.
create or replace function public.protect_profile_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not (select public.is_admin())
     and current_setting('app.candidate_claim_internal', true) is distinct from 'on' then
    if new.role is distinct from old.role then
      raise exception 'Modification du rôle interdite.';
    end if;
    if new.candidate_code is distinct from old.candidate_code then
      raise exception 'Modification de l’identifiant candidat interdite.';
    end if;
    if new.phone is distinct from old.phone then
      raise exception 'Modification du téléphone de connexion interdite. Contactez la Direction.';
    end if;
  end if;
  return new;
end;
$function$;

create unique index if not exists profiles_candidate_code_unique
  on public.profiles(candidate_code)
  where candidate_code is not null and candidate_code <> '';

commit;
