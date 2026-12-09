# Journal d’application — Supabase TEST — 9 décembre 2026

## Périmètre

- Projet : `LS-PSYCHOPEDA-TEST`
- Référence : `efwkgksgpcwjcjbzwtia`
- Région : `eu-west-2`
- État observé : `ACTIVE_HEALTHY`
- Production `gsjuduwnqnrpaxrekiwc` : hors périmètre, aucune opération effectuée.

## Migrations appliquées

Les huit migrations suivantes ont été appliquées dans l’ordre et figurent dans l’historique Supabase :

1. `20261209082650` — `admin_service_request_workflow`
2. `20261209082659` — `admin_candidate_inscription_workflow`
3. `20261209082709` — `premium_access_entitlement`
4. `20261209082719` — `announcements_and_service_catalog`
5. `20261209082732` — `service_request_payment_link`
6. `20261209082749` — `course_lesson_management`
7. `20261209082810` — `daily_exercise_engine`
8. `20261209082819` — `document_library_and_storage_policies`

## Vérifications réalisées

- Les huit versions apparaissent dans l’historique des migrations du projet TEST.
- Les tables `announcements`, `lessons` et `daily_exercises` ont RLS activé.
- Les candidats et visiteurs ne disposent pas d’un accès direct `SELECT` à `daily_exercises`; seul `service_role` y accède.
- Le hook Auth est exécutable par `supabase_auth_admin`; les RPC d’administration testées ne sont pas exécutables par `anon`.
- Le bucket `premium-documents` est privé et les quatre politiques Storage prévues sont présentes.
- Trois QCM ont été insérés comme brouillons non publiés.
- Les tables métier de demandes, inscriptions, paiements, annonces et leçons sont restées vides dans cette base de test au moment du contrôle.
- L’analyse Supabase n’a signalé aucun problème de sécurité; elle a signalé des avis informatifs sur les tables protégées sans policy et des avertissements de performance sur un index redondant et des policies permissives multiples. Ces avis ne constituent pas une homologation fonctionnelle.

## Limites restantes

- Aucun test réel de création/activation de compte, SMS OTP ou parcours Auth.
- Aucun test end-to-end de demande, dépôt de preuve, validation de paiement, déverrouillage de formation ou mode veille.
- Aucun test réel de téléchargement Storage/signature d’URL.
- Les trois QCM restent à relire par la Direction pédagogique avant publication.
- Les réglages OTP 10 minutes, fournisseur SMS et anti-abus/CAPTCHA restent à configurer/valider dans Supabase Auth.
- Netlify n’a pas été modifié et aucun déploiement n’a été lancé.
- Aucune migration ou écriture en production.

## Second lot — compléments du plan maître

Treize migrations supplémentaires ont ensuite été appliquées au même projet TEST, après préparation et vérification du code local. L'historique contient désormais **33 migrations au total** (12 migrations antérieures au lot du 9 décembre, 8 migrations du premier lot et 12 migrations de compléments).

9. `20261209100800` — `master_plan_completion_20261209` : provenance, tickets, vidéothèque, devoirs, campagne Moteur d'urgence, registre des demandes d'ajustement de paiement et champs de remise de service.
10. `20261209100855` — `support_ticket_description_20261209` : description initiale des tickets.
11. `20261209100934` — `consolidate_new_module_read_policies_20261209` : consolidation des policies de lecture vidéo/devoirs.
12. `20261209101012` — `diagnostic_lead_attribution_20261209` : champs de provenance sur Auscultation.
13. `20261209101123` — `video_policy_initplan_20261209` : optimisation de la policy vidéo.
14. `20261209101137` — `homework_rule_neutrality_20261209` : neutralité du barème et échéances facultatives.
15. `20261209101301` — `urgent_engine_atomic_reservation_20261209` : RPC de campagne et attribution atomique des places.
16. `20261209101421` — `service_deliverable_closure_20261209` : clôture uniquement après remise du livrable.
17. `20261209101605` — `urgent_engine_capacity_guard_20261209` : interdiction de réduire une capacité sous les places attribuées.
18. `20261209101621` — `payment_adjustment_resolution_20261209` : référence et note de traitement manuel des demandes de réexamen.

### Vérifications du second lot

- Les trois RPC sensibles du lot (configuration de campagne, décision/réservation Moteur d'urgence et clôture avec livrable) sont présents dans le schéma TEST.
- RLS est activée sur les nouvelles tables ; les journaux d'attribution, campagnes/réservations et ajustements de paiement sont réservés au serveur.
- Les nouvelles tables sont restées vides après migration : aucun ticket, événement de prospect, vidéo, devoir, réservation ou demande de remboursement n'a été créé pour un candidat réel.
- L'analyse Supabase ne rapporte pas de nouvelle alerte critique. Les avertissements restants concernent les policies permissives multiples préexistantes sur `announcements`, `courses` et `lessons`.
- Ne pas rejouer les migrations. Les migrations TEST ne constituent pas une autorisation de migration PRODUCTION.

19. `20261209101937` — `support_ticket_write_lockdown_20261209` : toutes les écritures de tickets/messages passent par les endpoints serveur avec contrôle de propriétaire et limitation de débit ; le rôle candidat ne peut plus écrire directement via PostgREST.

20. `20261209102543` — `diagnostic_deliverable_closure_20261209` : clôture Auscultation uniquement après paiement confirmé et remise d'un livrable décrit.


### Correctif de performance supplémentaire

La migration `20261209103216_drop_duplicate_premium_access_index` a supprimé l’index unique redondant `premium_access_user_document_key` sur TEST. La contrainte UNIQUE canonique `premium_access_user_id_document_id_key` est conservée. Après vérification, l’avertissement d’index dupliqué a disparu ; restent uniquement les trois avertissements de policies SELECT multiples sur `announcements`, `courses` et `lessons`.
