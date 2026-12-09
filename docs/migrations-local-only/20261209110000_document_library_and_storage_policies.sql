-- À EXAMINER ET À AUTORISER AVANT APPLICATION.
-- Bibliothèque de documents : upload réservé aux administrateurs, téléchargement filtré par RLS.

-- Les lignes documents restent la source d'autorisation.
grant select,insert,update,delete on public.documents to authenticated,service_role;
-- une règle globale qui pourrait contourner l'accès par formation ou l'accès Premium.
drop policy if exists lsps_premium_documents_access on storage.objects;
create policy lsps_premium_documents_access on storage.objects
for select to authenticated
using (
  bucket_id='premium-documents'
  and (
    (select private.is_admin())
    or exists(select 1 from public.documents d where d.storage_path=objects.name)
  )
);

drop policy if exists lsps_premium_documents_admin_insert on storage.objects;
create policy lsps_premium_documents_admin_insert on storage.objects
for insert to authenticated
with check (
  bucket_id='premium-documents'
  and (select private.is_admin())
  and (storage.foldername(name))[1]=(select auth.uid())::text
);
drop policy if exists lsps_premium_documents_admin_update on storage.objects;
create policy lsps_premium_documents_admin_update on storage.objects
for update to authenticated
using (
  bucket_id='premium-documents'
  and (select private.is_admin())
  and (storage.foldername(name))[1]=(select auth.uid())::text
)
with check (
  bucket_id='premium-documents'
  and (select private.is_admin())
  and (storage.foldername(name))[1]=(select auth.uid())::text
);
drop policy if exists lsps_premium_documents_admin_delete on storage.objects;
create policy lsps_premium_documents_admin_delete on storage.objects
for delete to authenticated
using (
  bucket_id='premium-documents'
  and (select private.is_admin())
  and (storage.foldername(name))[1]=(select auth.uid())::text
);

drop policy if exists documents_admin_insert on public.documents;
create policy documents_admin_insert on public.documents
for insert to authenticated with check((select private.is_admin()));
drop policy if exists documents_admin_update on public.documents;
create policy documents_admin_update on public.documents
for update to authenticated using((select private.is_admin())) with check((select private.is_admin()));
drop policy if exists documents_admin_delete on public.documents;
create policy documents_admin_delete on public.documents
for delete to authenticated using((select private.is_admin()));
