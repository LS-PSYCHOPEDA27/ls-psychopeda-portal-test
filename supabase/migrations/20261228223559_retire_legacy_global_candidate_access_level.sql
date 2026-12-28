-- Retire the legacy global tuition helper.
-- Current document/course access uses candidate_access_level_for_formation(),
-- which binds verified tuition payments to the candidate's approved inscription.
-- No database policy/view/function or inspected portal client calls this legacy helper.
REVOKE ALL ON FUNCTION private.candidate_access_level() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.candidate_access_level() TO service_role;
