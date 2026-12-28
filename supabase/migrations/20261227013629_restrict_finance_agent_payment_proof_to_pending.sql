CREATE OR REPLACE FUNCTION private.can_read_payment_proof(p_object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_admin()
    OR (
      private.has_profile_role((SELECT auth.uid()), 'finance_agent')
      AND EXISTS (
        SELECT 1
        FROM public.payments AS p
        WHERE p.proof_path = p_object_name
          AND p.status = 'pending'
      )
    );
$function$;

REVOKE ALL ON FUNCTION private.can_read_payment_proof(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_read_payment_proof(text) TO authenticated, service_role;

ALTER POLICY lsps_payment_proofs_admin_read
ON storage.objects
USING (
  bucket_id = 'payment-proofs'
  AND private.can_read_payment_proof(name)
);
