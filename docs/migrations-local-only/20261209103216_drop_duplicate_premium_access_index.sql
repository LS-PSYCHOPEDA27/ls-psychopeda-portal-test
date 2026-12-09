-- Supabase TEST only: remove the redundant standalone unique index.
-- The canonical UNIQUE constraint/index premium_access_user_id_document_id_key remains.
DROP INDEX IF EXISTS public.premium_access_user_document_key;
