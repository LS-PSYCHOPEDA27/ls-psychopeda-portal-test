-- OBSOLÈTE / REMPLACÉ le 2026-12-09.
-- Le verrou mode veille a déjà été appliqué et vérifié directement sur PRODUCTION.
-- Ne pas exécuter ce script : il ne correspond plus exactement aux policies actives.
-- Voir docs/remediation-applied/20261209_production_security_mode_veille_and_privileges.sql.
-- Objectif : interdire les téléchargements de documents/ressources candidats lorsque profiles.access_mode <> 'active'.
-- À exécuter uniquement après backup/restauration testée et validation de la matrice de rôles.

create or replace function private.candidate_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'candidate'
      and coalesce(p.access_mode, 'watch') = 'active'
  );
$function$;
revoke all on function private.candidate_is_active() from public, anon;
grant execute on function private.candidate_is_active() to authenticated, service_role;

-- Conserve l'accès au personnel habilité ; pour un candidat, exige le mode actif.
drop policy if exists documents_read_entitled_admin on public.documents;
create policy documents_read_entitled_admin on public.documents
for select to authenticated
using (
  (select private.is_admin())
  or (select private.is_pedagogical_manager())
  or (select private.is_finance_agent())
  or (
    (select private.candidate_is_active())
    and (
      not is_premium
      or exists (
        select 1
        from public.premium_access pa
        where pa.user_id = (select auth.uid())
          and pa.active = true
          and (pa.expires_at is null or pa.expires_at > now())
      )
    )
  )
);

-- Le bucket reste privé ; le contrôle admin est conservé.
drop policy if exists ls_premium_read_authorized on storage.objects;
create policy ls_premium_read_authorized on storage.objects
for select to authenticated
using (
  bucket_id = 'ls-premium'
  and (
    (select private.is_admin())
    or (
      (select private.candidate_is_active())
      and exists (
        select 1
        from public.documents d
        join public.premium_access pa on pa.user_id = (select auth.uid())
        where d.storage_path = name
          and d.is_premium = true
          and pa.active = true
          and (pa.expires_at is null or pa.expires_at > now())
      )
    )
  )
);

-- Après application : tester un candidat actif, un candidat en mode watch,
-- un candidat sans droit Premium, un candidat avec droit expiré et un admin.
