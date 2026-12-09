-- TRACE D’AUDIT — SQL DÉJÀ APPLIQUÉ EN PRODUCTION le 2026-12-09.
-- Ne pas rejouer aveuglément : ce fichier documente les opérations exécutées via execute_sql.

REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON TABLE public.candidate_pre_registrations FROM authenticated;

ALTER POLICY documents_read_entitled_admin ON public.documents USING (
  (SELECT private.is_admin())
  OR (
    EXISTS (SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND (p.role <> 'candidate' OR p.access_mode = 'active'))
    AND (
      NOT is_premium
      OR EXISTS (SELECT 1 FROM public.premium_access pa
        WHERE pa.document_id = documents.id
          AND pa.user_id = (SELECT auth.uid())
          AND pa.active
          AND (pa.expires_at IS NULL OR pa.expires_at > now()))
    )
  )
);

ALTER POLICY ls_premium_read_authorized ON storage.objects USING (
  bucket_id = 'ls-premium'
  AND (
    (SELECT private.is_admin())
    OR (
      EXISTS (SELECT 1 FROM public.profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.access_mode = 'active')
      AND EXISTS (SELECT 1
        FROM public.documents d
        JOIN public.premium_access pa ON pa.document_id = d.id
        WHERE d.storage_path = objects.name
          AND d.is_premium = true
          AND pa.user_id = (SELECT auth.uid())
          AND pa.active = true
          AND (pa.expires_at IS NULL OR pa.expires_at > now()))
    )
  )
);

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
