-- LS-PSYCHOPEDA — PROPOSITION DE REMÉDIATION À EXAMINER
-- Écrit uniquement dans la copie locale. NON EXÉCUTÉ.
-- Requiert une autorisation distincte pour chaque environnement.
-- Ne contient aucune suppression de données.

-- ---------------------------------------------------------------------
-- PRODUCTION : protéger les 7 préinscriptions historiques.
-- RLS ne bloque pas TRUNCATE. Retirer ce privilège au rôle client.
-- ---------------------------------------------------------------------
-- REVOKE TRUNCATE ON TABLE public.candidate_pre_registrations FROM authenticated;

-- Vérification après application (à exécuter séparément en lecture seule) :
-- SELECT has_table_privilege('authenticated', 'public.candidate_pre_registrations', 'TRUNCATE') AS authenticated_can_truncate;
-- Attendu : false.

-- ---------------------------------------------------------------------
-- TEST : retirer TRUNCATE des rôles clients avant comptes de recette.
-- ---------------------------------------------------------------------
-- REVOKE TRUNCATE ON TABLE public.announcements, public.lessons, public.premium_access FROM anon, authenticated;
-- REVOKE TRUNCATE ON TABLE public.homework_assignments, public.homework_submissions,
--   public.support_ticket_messages, public.support_tickets, public.video_library FROM authenticated;

-- Vérifications après application :
-- SELECT c.relname, r.rolname,
--        has_table_privilege(r.rolname, c.oid, 'TRUNCATE') AS can_truncate
-- FROM pg_class c
-- JOIN pg_namespace n ON n.oid = c.relnamespace
-- CROSS JOIN pg_roles r
-- WHERE n.nspname = 'public'
--   AND c.relname IN ('announcements','lessons','premium_access','homework_assignments',
--     'homework_submissions','support_ticket_messages','support_tickets','video_library')
--   AND r.rolname IN ('anon','authenticated')
-- ORDER BY c.relname, r.rolname;
-- Attendu : false pour toutes les lignes.

-- ---------------------------------------------------------------------
-- TEST : premium_access ne doit pas être modifiable directement par les
-- rôles clients ; les écritures passent par le service autorisé.
-- Conserver SELECT pour authenticated si nécessaire à l'écran candidat.
-- ---------------------------------------------------------------------
-- REVOKE ALL PRIVILEGES ON TABLE public.premium_access FROM anon;
-- REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
--   ON TABLE public.premium_access FROM authenticated;
-- GRANT SELECT ON TABLE public.premium_access TO authenticated;

-- ---------------------------------------------------------------------
-- ACL PAR DÉFAUT : ne pas exécuter de REVOKE global dans ce fichier.
-- Les rôles postgres et supabase_admin ont des ACL par défaut globales
-- trop permissives pour TABLES, FUNCTIONS et SEQUENCES. Avant correction :
-- 1) inventorier les propriétaires réellement utilisés par les migrations ;
-- 2) établir les grants minimaux requis par objet ;
-- 3) vérifier les fonctions RPC, les endpoints serveur et les séquences ;
-- 4) préparer un changement distinct et contrôler les ACL résultantes.
-- ---------------------------------------------------------------------
