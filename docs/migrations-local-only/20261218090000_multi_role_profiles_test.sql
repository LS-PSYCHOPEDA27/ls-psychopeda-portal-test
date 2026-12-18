-- LS-PSYCHOPEDA — rôles multiples des profils (ENVIRONNEMENT TEST)
-- Le champ role est conservé pour compatibilité avec les contrôles existants.
-- roles devient la liste d'autorisations, non modifiable par les utilisateurs eux-mêmes.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS roles text[];

UPDATE public.profiles
SET roles = ARRAY[role]::text[]
WHERE roles IS NULL OR cardinality(roles) = 0;

ALTER TABLE public.profiles
  ALTER COLUMN roles SET DEFAULT ARRAY['candidate']::text[],
  ALTER COLUMN roles SET NOT NULL;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND conname = 'profiles_roles_valid_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_roles_valid_check
      CHECK (
        cardinality(roles) > 0
        AND roles <@ ARRAY['candidate', 'admin']::text[]
        AND role = ANY(roles)
      );
  END IF;
END;
$migration$;

CREATE OR REPLACE FUNCTION private.has_profile_role(p_user_id uuid, p_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = p_user_id
      AND p_role = ANY(p.roles)
  );
$function$;

REVOKE ALL ON FUNCTION private.has_profile_role(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.has_profile_role(uuid, text) FROM authenticated;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT private.has_profile_role((SELECT auth.uid()), 'admin');
$function$;

CREATE OR REPLACE FUNCTION private.candidate_access_level()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_mode text;
  v_approved boolean;
  v_paid bigint;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN RETURN 'none'; END IF;

  SELECT p.access_mode INTO v_mode
  FROM public.profiles p
  WHERE p.id = (SELECT auth.uid());

  IF NOT private.has_profile_role((SELECT auth.uid()), 'candidate')
     OR COALESCE(v_mode, 'veille') <> 'active' THEN
    RETURN 'none';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.inscriptions i
    WHERE i.user_id = (SELECT auth.uid()) AND i.status = 'approved'
  ) INTO v_approved;

  IF NOT v_approved THEN RETURN 'none'; END IF;

  SELECT COALESCE(SUM(p.amount), 0) INTO v_paid
  FROM public.payments p
  WHERE p.user_id = (SELECT auth.uid())
    AND p.status = 'confirmed'
    AND p.payment_type IN ('tuition', 'scolarite');

  IF v_paid >= 20000 THEN RETURN 'full'; END IF;
  IF v_paid >= 10000 THEN RETURN 'partial'; END IF;
  RETURN 'none';
END;
$function$;

CREATE OR REPLACE FUNCTION private.candidate_access_level_for_formation(p_formation text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_mode text;
  v_level integer;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR p_formation IS NULL THEN RETURN 'none'; END IF;

  SELECT access_mode INTO v_mode
  FROM public.profiles
  WHERE id = (SELECT auth.uid());

  IF NOT private.has_profile_role((SELECT auth.uid()), 'candidate')
     OR COALESCE(v_mode, 'veille') <> 'active' THEN
    RETURN 'none';
  END IF;

  SELECT COALESCE(MAX(
    CASE
      WHEN COALESCE(paid.total_paid, 0) >= i.tuition_due THEN 2
      WHEN COALESCE(paid.total_paid, 0) >= CEIL(i.tuition_due / 2.0) THEN 1
      ELSE 0
    END
  ), 0) INTO v_level
  FROM public.inscriptions i
  LEFT JOIN LATERAL (
    SELECT SUM(p.amount) AS total_paid
    FROM public.payments p
    WHERE p.inscription_id = i.id
      AND p.user_id = (SELECT auth.uid())
      AND p.status = 'confirmed'
      AND p.payment_type IN ('tuition', 'scolarite')
  ) paid ON true
  WHERE i.user_id = (SELECT auth.uid())
    AND i.status = 'approved'
    AND (COALESCE(i.registration_fee, 0) = 0 OR EXISTS (
      SELECT 1 FROM public.payments rp
      WHERE rp.inscription_id = i.id
        AND rp.user_id = (SELECT auth.uid())
        AND rp.payment_type = 'inscription'
        AND rp.status = 'confirmed'
    ))
    AND LOWER(BTRIM(i.formation)) = LOWER(BTRIM(p_formation))
    AND COALESCE(i.tuition_due, 0) > 0;

  RETURN CASE WHEN v_level >= 2 THEN 'full' WHEN v_level = 1 THEN 'partial' ELSE 'none' END;
END;
$function$;

CREATE OR REPLACE FUNCTION private.candidate_is_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND private.has_profile_role(p.id, 'candidate')
      AND p.access_mode = 'active'
      AND EXISTS (
        SELECT 1 FROM public.inscriptions i
        WHERE i.user_id = p.id AND i.status = 'approved'
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_candidate_access_mode(
  p_candidate_id uuid,
  p_access_mode text,
  p_reason text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_admin_id uuid := (SELECT auth.uid());
  v_old public.profiles%rowtype;
  v_new public.profiles%rowtype;
  v_reason text := LEFT(BTRIM(COALESCE(p_reason, '')), 500);
BEGIN
  IF v_admin_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_admin_id AND 'admin' = ANY(roles)) THEN
    RAISE EXCEPTION 'admin_required' USING errcode = '42501';
  END IF;

  IF p_access_mode IS NULL OR p_access_mode NOT IN ('active', 'veille') THEN
    RAISE EXCEPTION 'invalid_access_mode' USING errcode = '22023';
  END IF;

  IF p_access_mode = 'veille' AND char_length(v_reason) < 5 THEN
    RAISE EXCEPTION 'access_reason_required' USING errcode = '22023';
  END IF;

  SELECT * INTO v_old
  FROM public.profiles
  WHERE id = p_candidate_id
    AND 'candidate' = ANY(roles)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'candidate_not_found' USING errcode = 'P0002';
  END IF;

  UPDATE public.profiles
  SET access_mode = p_access_mode,
      access_mode_reason = CASE WHEN p_access_mode = 'veille' THEN v_reason ELSE NULL END
  WHERE id = p_candidate_id
  RETURNING * INTO v_new;

  INSERT INTO public.admin_audit_log(
    table_name, record_id, action, actor_user_id, old_data, new_data
  ) VALUES (
    'profiles', p_candidate_id::text,
    CASE WHEN p_access_mode = 'active' THEN 'candidate_access_activated' ELSE 'candidate_access_suspended' END,
    v_admin_id, to_jsonb(v_old), to_jsonb(v_new)
  );

  RETURN jsonb_build_object(
    'candidate_id', v_new.id,
    'access_mode', v_new.access_mode,
    'access_mode_reason', v_new.access_mode_reason,
    'updated_at', clock_timestamp()
  );
END;
$function$;

COMMENT ON COLUMN public.profiles.roles IS
  'Trusted role memberships managed by privileged administration; never sourced from user-editable Auth metadata.';
