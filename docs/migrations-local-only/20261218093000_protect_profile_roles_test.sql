-- Protection complémentaire des rôles (ENVIRONNEMENT TEST uniquement).
-- Même un profil administrateur ne peut pas s'attribuer lui-même un rôle via l'API REST.

CREATE OR REPLACE FUNCTION private.protect_profile_role_memberships()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.roles IS DISTINCT FROM OLD.roles)
     AND COALESCE((SELECT auth.role()), '') = 'authenticated' THEN
    RAISE EXCEPTION 'profile_role_membership_managed_server_side'
      USING errcode = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.protect_profile_role_memberships() FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (role, roles) ON public.profiles FROM anon, authenticated;

DROP TRIGGER IF EXISTS protect_profile_role_memberships ON public.profiles;
CREATE TRIGGER protect_profile_role_memberships
BEFORE UPDATE OF role, roles ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION private.protect_profile_role_memberships();

COMMENT ON FUNCTION private.protect_profile_role_memberships() IS
  'Blocks authenticated API sessions from changing trusted profile role memberships.';
