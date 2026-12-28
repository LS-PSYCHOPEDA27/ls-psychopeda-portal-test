-- TEST only: require verified registration payments for free course/lesson reads.
-- Also remove unnecessary PUBLIC/anon execution from entitlement helper functions.
DO $$
DECLARE r record; v_expr text; v_relid oid;
BEGIN
  FOR r IN
    SELECT p.polname, n.nspname, c.relname, p.polrelid, p.polqual
    FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public'
      AND (c.relname,p.polname) IN
        (('courses','courses_authenticated_read'),('lessons','lessons_authenticated_read'))
  LOOP
    v_expr := pg_get_expr(r.polqual, r.polrelid);
    IF position('rp.verified_at' in v_expr)=0 THEN
      v_expr := replace(v_expr,
        '(rp.status = ''confirmed''::text)',
        '((rp.status = ''confirmed''::text) AND (rp.verified_at IS NOT NULL))');
      IF position('rp.verified_at' in v_expr)=0 THEN
        RAISE EXCEPTION 'Could not safely harden policy %.%',r.relname,r.polname;
      END IF;
      EXECUTE format('ALTER POLICY %I ON %I.%I USING (%s)',r.polname,r.nspname,r.relname,v_expr);
    END IF;
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION private.candidate_can_access_document(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.candidate_can_access_document(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION private.candidate_can_access_content_level(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.candidate_can_access_content_level(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION private.is_finance_agent() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_finance_agent() TO authenticated, service_role;
