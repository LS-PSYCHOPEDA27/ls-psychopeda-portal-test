# Ordre des migrations et runbook — 9 décembre 2026

## État confirmé

- Projet TEST : `efwkgksgpcwjcjbzwtia`, région `eu-west-2`, état `ACTIVE_HEALTHY`.
- Historique Supabase TEST : **33 migrations enregistrées**.
- Fichiers SQL dans `docs/migrations-local-only/` : **21 fichiers**, tous appliqués à TEST.
- Les 12 migrations antérieures à ce dossier restent dans l'historique TEST.
- **Ne pas rejouer** les 21 fichiers. Toute nouvelle migration doit porter un nouvel identifiant, être relue et être appliquée séparément en TEST.
- PRODUCTION `gsjuduwnqnrpaxrekiwc` : aucune écriture ; aucun déploiement Netlify n'a été effectué.

## 21 fichiers SQL locaux appliqués dans l'ordre

| Ordre | Fichier | Objet |
|---:|---|---|
| 1 | `20261209080000_admin_service_request_workflow.sql` | File admin et traitement des demandes de service |
| 2 | `20261209083000_admin_candidate_inscription_workflow.sql` | Approbation des inscriptions, frais et scolarité par dossier |
| 3 | `20261209090000_premium_access_entitlement.sql` | Droits Premium liés aux paiements confirmés |
| 4 | `20261209091000_announcements_and_service_catalog.sql` | Annonces et catalogue de services |
| 5 | `20261209093000_service_request_payment_link.sql` | Liaison paiements/demandes/inscriptions et anti-doublon |
| 6 | `20261209100000_course_lesson_management.sql` | Cours, leçons et accès par formation |
| 7 | `20261209103000_daily_exercise_engine.sql` | QCM, visiteurs SMS, quota global et correction différée |
| 8 | `20261209110000_document_library_and_storage_policies.sql` | Bibliothèque et Storage privé |
| 9 | `20261209120000_master_plan_completion.sql` | Provenance, tickets, vidéos, devoirs, Moteur, ajustements et livrables |
| 10 | `20261209123000_support_ticket_description.sql` | Description initiale des tickets |
| 11 | `20261209130000_consolidate_new_module_read_policies.sql` | Consolidation des policies vidéo/devoirs |
| 12 | `20261209133000_diagnostic_lead_attribution.sql` | Provenance Auscultation |
| 13 | `20261209140000_video_policy_initplan.sql` | Optimisation RLS vidéo |
| 14 | `20261209143000_homework_rule_neutrality.sql` | Pas de barème imposé ; échéance facultative |
| 15 | `20261209150000_urgent_engine_atomic_reservation.sql` | RPC de réservation atomique du Moteur d'urgence |
| 16 | `20261209160000_service_deliverable_closure.sql` | Clôture après remise du livrable |
| 17 | `20261209170000_urgent_engine_capacity_guard.sql` | Protection contre réduction sous places attribuées |
| 18 | `20261209173000_payment_adjustment_resolution.sql` | Référence et note de traitement manuel |
| 19 | `20261209180000_support_ticket_write_lockdown.sql` | Écritures des tickets réservées aux endpoints serveur |
| 20 | `20261209190000_diagnostic_deliverable_closure.sql` | Clôture Auscultation après paiement confirmé et remise |
| 21 | `20261209103216_drop_duplicate_premium_access_index.sql` | Suppression de l’index UNIQUE redondant sur TEST ; la contrainte UNIQUE canonique est conservée |

Les identifiants `version` réellement enregistrés sont consignés dans `docs/DEPLOIEMENT_MIGRATIONS_TEST_2026-12-09.md`.

## Contrôles après migration

- Vérifier les colonnes, contraintes, RPC, grants, policies RLS et Storage.
- Vérifier que les nouvelles tables restent vides avant toute recette candidate.
- Exécuter les tests SQL transactionnels avec données synthétiques, puis rollback.
- Rejouer `npm run check`, `npm test`, `npm run build`.
- Faire les scénarios navigateur avec un compte candidat et un compte admin de TEST.
- Ne jamais copier les données historiques de production vers TEST sans nécessité, minimisation et autorisation.

## Variables Netlify serveur de TEST

- `SUPABASE_URL` : URL du projet TEST.
- `SUPABASE_SECRET_KEY` : clé serveur/secret, jamais publiée dans `site/`.
- `SUPABASE_PUBLISHABLE_KEY` ou `SUPABASE_ANON_KEY` : clé publique uniquement pour les endpoints utilisant le JWT candidat et les policies RLS.
- `ALLOWED_ORIGINS` : origines exactes du site de recette.
- `RATE_LIMIT_PEPPER`, `PAYMENT_ACCESS_TOKEN_SECRET`, `DAILY_EXERCISE_HMAC_SECRET` : secrets distincts d'au moins 32 caractères.
- `DAILY_EXERCISE_CORRECTION_DELAY_MINUTES` : délai provisoire `180`, à confirmer par la Direction pédagogique.
- `PUBLIC_PAYMENT_PROOF_BUCKET=payment-proofs` et `PUBLIC_PREMIUM_DOCUMENTS_BUCKET=premium-documents` en TEST ; PRODUCTION utilise par défaut `ls-payment-proofs` et `ls-premium`.
- `PAYMENT_MODE=mock` tant que les opérateurs ne sont pas homologués.

## Variables navigateur de build

`npm run build` génère `site/candidate-config.js` :
- `preview` : client déconnecté.
- `test` : ref exact `efwkgksgpcwjcjbzwtia` et hostname de recette.
- `production` : ref exact `gsjuduwnqnrpaxrekiwc`, avec deux confirmations explicites.

## Compatibilité PRODUCTION / TEST

Les schémas ne sont pas identiques. Lire `docs/PRODUCTION_SCHEMA_DRIFT_AND_RECONCILIATION_2026-12-09.md` avant toute migration. Le script `docs/migrations-production-pending/20261209_mode_veille_download_lockdown.sql` est préparé mais non appliqué.

## Conditions avant production

1. Terminer l'audit comparatif TEST/PRODUCTION (RLS, SECURITY DEFINER, grants, Storage, Auth, données).
2. Valider les décisions métier et les brouillons juridiques.
3. Tester les parcours intégrés, les sauvegardes/restaurations et le rollback.
4. Obtenir une autorisation spécifique pour les migrations PRODUCTION et une autorisation distincte pour le déploiement public.
