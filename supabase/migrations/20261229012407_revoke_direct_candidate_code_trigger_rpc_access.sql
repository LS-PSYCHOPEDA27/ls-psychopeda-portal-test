-- The function is a trigger implementation, not a client-facing RPC.
-- The trigger continues to invoke it as the trigger owner; direct API callers do not need EXECUTE.
REVOKE ALL ON FUNCTION public.assign_candidate_code_on_approval() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_candidate_code_on_approval() TO service_role;
