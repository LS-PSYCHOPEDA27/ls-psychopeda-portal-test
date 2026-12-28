# Réconciliation des migrations Supabase TEST / GitHub
Date de contrôle : 2026-12-28
Projet TEST : `efwkgksgpcwjcjbzwtia`
Dépôt : `LS-PSYCHOPEDA27/ls-psychopeda-portal-test`
Branche : `sec-remediation-20261227`

## Résultat
- Migrations enregistrées dans `supabase_migrations.schema_migrations` (API Supabase) : **69**
- Fichiers SQL présents sous `supabase/migrations/` dans la branche : **4**
- Correspondances exactes : **4**
- Migrations enregistrées sans fichier SQL correspondant : **65**

## Fichiers SQL présents
- `20261227012524_allow_finance_agent_payment_review.sql`
- `20261227012606_allow_finance_agent_payment_proof_read.sql`
- `20261227012851_daily_exercise_visitor_token_rate_limit.sql`
- `20261227013629_restrict_finance_agent_payment_proof_to_pending.sql`

## Historique TEST complet
| Version | Migration | Fichier dans Git |
|---|---|---|
| `20261207145603` | `lsps_payments_access_test_v1` | **Manquant** |
| `20261207145637` | `lsps_private_storage_and_veille_guard_v1` | **Manquant** |
| `20261207145716` | `lsps_admin_payment_verification_service_only_v1` | **Manquant** |
| `20261207145736` | `lsps_lockdown_and_index_tuning_v1` | **Manquant** |
| `20261207151244` | `manual_payment_proof_upload` | **Manquant** |
| `20261207163224` | `daily_exercise_phone_quota_server_v1` | **Manquant** |
| `20261207171115` | `candidate_service_requests_public_forms` | **Manquant** |
| `20261208010438` | `approved_enrollment_access_gate` | **Manquant** |
| `20261208011726` | `least_privilege_public_content_tables` | **Manquant** |
| `20261208063219` | `require_preregistration_before_auth_signup` | **Manquant** |
| `20261208071039` | `least_privilege_inscriptions_table` | **Manquant** |
| `20261208230823` | `daily_exercise_submission_contract_v1` | **Manquant** |
| `20261209082650` | `admin_service_request_workflow` | **Manquant** |
| `20261209082659` | `admin_candidate_inscription_workflow` | **Manquant** |
| `20261209082709` | `premium_access_entitlement` | **Manquant** |
| `20261209082719` | `announcements_and_service_catalog` | **Manquant** |
| `20261209082732` | `service_request_payment_link` | **Manquant** |
| `20261209082749` | `course_lesson_management` | **Manquant** |
| `20261209082810` | `daily_exercise_engine` | **Manquant** |
| `20261209082819` | `document_library_and_storage_policies` | **Manquant** |
| `20261209100800` | `master_plan_completion_20261209` | **Manquant** |
| `20261209100855` | `support_ticket_description_20261209` | **Manquant** |
| `20261209100934` | `consolidate_new_module_read_policies_20261209` | **Manquant** |
| `20261209101012` | `diagnostic_lead_attribution_20261209` | **Manquant** |
| `20261209101123` | `video_policy_initplan_20261209` | **Manquant** |
| `20261209101137` | `homework_rule_neutrality_20261209` | **Manquant** |
| `20261209101301` | `urgent_engine_atomic_reservation_20261209` | **Manquant** |
| `20261209101421` | `service_deliverable_closure_20261209` | **Manquant** |
| `20261209101605` | `urgent_engine_capacity_guard_20261209` | **Manquant** |
| `20261209101621` | `payment_adjustment_resolution_20261209` | **Manquant** |
| `20261209101937` | `support_ticket_write_lockdown_20261209` | **Manquant** |
| `20261209102543` | `diagnostic_deliverable_closure_20261209` | **Manquant** |
| `20261209103216` | `drop_duplicate_premium_access_index` | **Manquant** |
| `20261210031727` | `candidate_preregistration_auth_hook` | **Manquant** |
| `20261210033029` | `auth_hook_reject_phone_less_signup` | **Manquant** |
| `20261210033108` | `auth_hook_reject_phone_less_signup` | **Manquant** |
| `20261210121837` | `email_identity_and_notification_outbox` | **Manquant** |
| `20261210121848` | `email_only_identity_and_request_routing` | **Manquant** |
| `20261210123046` | `require_profile_email_for_new_accounts` | **Manquant** |
| `20261210123249` | `email_required_for_new_candidate_records` | **Manquant** |
| `20261210123619` | `lock_profile_email_trigger_function_permissions` | **Manquant** |
| `20261210232956` | `admin_set_candidate_access_mode` | **Manquant** |
| `20261210233412` | `admin_candidate_access_invoker_rls` | **Manquant** |
| `20261211211054` | `email_auth_profile_sync` | **Manquant** |
| `20261212015544` | `email_only_public_service_requests` | **Manquant** |
| `20261212065631` | `correct_test_notification_recipient_default` | **Manquant** |
| `20261212155714` | `fix_profile_email_validation_regex` | **Manquant** |
| `20261213053836` | `secure_test_email_notification_claiming` | **Manquant** |
| `20261213062507` | `record_platform_identity_governance_20261213` | **Manquant** |
| `20261214103852` | `allow_email_only_candidate_signup_without_preregistration` | **Manquant** |
| `20261214164408` | `align_candidate_payment_function_schema` | **Manquant** |
| `20261218054204` | `multi_role_profiles_test` | **Manquant** |
| `20261218055031` | `protect_profile_roles_test` | **Manquant** |
| `20261227012524` | `allow_finance_agent_payment_review` | Oui |
| `20261227012606` | `allow_finance_agent_payment_proof_read` | Oui |
| `20261227012851` | `daily_exercise_visitor_token_rate_limit` | Oui |
| `20261227013629` | `restrict_finance_agent_payment_proof_to_pending` | Oui |
| `20261227023243` | `admin_rpcs_audit_hybrid_premium_20261227` | **Manquant** |
| `20261227023333` | `revoke_public_audit_trigger_exec_20261227` | **Manquant** |
| `20261227023647` | `course_catalog_and_inscription_amount_lock_20261227` | **Manquant** |
| `20261227023851` | `atomic_admin_content_support_adjustments_20261227` | **Manquant** |
| `20261227024639` | `align_document_storage_entitlements_20261227` | **Manquant** |
| `20261227025053` | `email_only_pre_registration_admin_link_20261227` | **Manquant** |
| `20261227025109` | `profiles_candidate_code_compat_20261227` | **Manquant** |
| `20261227025430` | `daily_exercise_visitor_token_rate_limit_20261227` | **Manquant** |
| `20261227025750` | `daily_exercise_admin_rpc_catalog_20261227` | **Manquant** |
| `20261227125713` | `atomic_payment_verification_audit_20261227` | **Manquant** |
| `20261227125800` | `unify_verified_hybrid_document_entitlements_20261227` | **Manquant** |
| `20261227125904` | `lockdown_payment_verification_rpc_20261227` | **Manquant** |

## Mise à jour après préparation
- Un fichier correctif forward-only a été ajouté : `supabase/migrations/20261228120000_harden_payment_rpc_role_and_tuition_snapshot.sql`.
- Il s'agit d'une migration **préparée**, non appliquée : elle ne figure pas dans l'historique Supabase TEST (69 versions inchangées).
- Le fichier a passé une exécution transactionnelle de validation suivie d'un `ROLLBACK` dans TEST. Les contrôles observés : rôle administrateur reconnu, aucun accès `authenticated` à la RPC, accès `service_role` conservé, snapshot vide renvoyant zéro et dates nulles.
- Les 4 fichiers SQL historiques recensés ci-dessus restent les seules correspondances exactes de l'historique ; le nouveau fichier est une migration corrective future, pas une reconstitution historique.

## Décision de sûreté
1. Ne pas recréer les migrations manquantes à partir des seuls noms : leur SQL original n'est pas disponible dans cette branche.
2. Ne pas marquer artificiellement les versions comme appliquées ou non appliquées.
3. Ne pas rejouer l'historique sur TEST ou PRODUCTION.
4. Récupérer les fichiers sources originaux depuis le dépôt/archives/CI ou reconstruire un **snapshot de référence** distinct, relu et comparé au schéma réel.
5. Ajouter ensuite uniquement des migrations correctives **forward-only**, avec de nouveaux numéros de version, sans réécrire l'historique.
6. Les sept dossiers historiques et leurs éventuels identifiants NULL doivent rester intacts.

## Corrections paiement à préparer après réconciliation
- Harmoniser le contrôle de rôle RPC avec le modèle multi-rôle TEST, sans supposer que `profiles.roles` existe en PRODUCTION.
- Conserver l'exécution de la RPC de vérification réservée à `service_role`, appelée uniquement après authentification et contrôle du rôle dans Edge.
- Harmoniser la liste financière : agent financier limité aux données nécessaires, téléphone et détails sensibles réservés à l'administrateur.
- Aligner le calcul des droits de scolarité sur les paiements `confirmed`, `verified_at IS NOT NULL`, rattachés à une inscription approuvée.
- Préserver les types différents de `payments.amount` (integer en TEST, numeric en PRODUCTION) en utilisant `numeric` dans les calculs.
- Vérifier le verrouillage par inscription et le statut `pending` pour empêcher les doubles validations et dépassements.

## Limites du contrôle
Ce document est un inventaire de réconciliation, pas une preuve que le SQL historique a été récupéré. Aucune migration n'a été appliquée par cette opération.
