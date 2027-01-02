-- Ajoute un lien nullable entre une demande publique d'inscription et son dossier candidat.
-- Les dossiers historiques restent inchangés : aucune mise à jour ni backfill.
alter table public.inscriptions
  add column if not exists service_request_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'inscriptions_service_request_id_fkey'
      and conrelid = 'public.inscriptions'::regclass
  ) then
    alter table public.inscriptions
      add constraint inscriptions_service_request_id_fkey
      foreign key (service_request_id)
      references public.candidate_service_requests(id)
      on delete restrict;
  end if;
end
$$;

create unique index if not exists inscriptions_service_request_id_uidx
  on public.inscriptions(service_request_id)
  where service_request_id is not null;

comment on column public.inscriptions.service_request_id is
  'Demande publique d’inscription à l’origine de ce dossier ; NULL pour les dossiers historiques.';
