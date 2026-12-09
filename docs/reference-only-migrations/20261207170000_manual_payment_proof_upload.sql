-- Recette uniquement. Ne pas appliquer au projet Supabase principal sans validation séparée.
-- Autorise chaque candidat authentifié à déposer un justificatif dans son propre dossier.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg','image/png','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists lsps_candidate_payment_proof_insert on storage.objects;
create policy lsps_candidate_payment_proof_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'payment-proofs'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and lower(storage.extension(name)) in ('pdf','png','jpg','jpeg')
);

-- Les candidats ne peuvent pas remplacer ou supprimer un justificatif déjà envoyé.
-- La lecture reste réservée à l'administration selon la politique existante.
