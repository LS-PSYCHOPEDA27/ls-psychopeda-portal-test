ALTER POLICY lsps_payment_proofs_admin_read
ON storage.objects
USING (
  bucket_id = 'payment-proofs'
  AND (
    private.is_admin()
    OR private.has_profile_role((SELECT auth.uid()), 'finance_agent')
  )
);
