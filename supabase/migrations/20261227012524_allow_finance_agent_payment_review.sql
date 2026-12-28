DO $migration$
DECLARE
  v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.admin_verify_payment(uuid,text,text,uuid)'::regprocedure)
    INTO v_definition;

  IF position('where id=p_admin_id and role=''admin''' in v_definition) = 0 THEN
    RAISE EXCEPTION 'Expected admin-only guard was not found; migration aborted';
  END IF;

  v_definition := replace(
    v_definition,
    'where id=p_admin_id and role=''admin''',
    'where id=p_admin_id and (role=''admin'' or roles @> ARRAY[''finance_agent'']::text[])'
  );

  EXECUTE v_definition;
END
$migration$;
