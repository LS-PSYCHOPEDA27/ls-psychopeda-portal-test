# Rapport d'exécution du plan maître — 9 décembre 2026

## Périmètre réellement exécuté

- Copie locale isolée : `ls-psychopeda-correction-isolee-2026-12-08`.
- Supabase TEST : `efwkgksgpcwjcjbzwtia` uniquement.
- Supabase PRODUCTION : audit comparatif réalisé, puis remédiations sécurité ciblées autorisées et appliquées le 9 décembre 2026 ; aucune donnée métier modifiée.
- Netlify : connexion du compte confirmée le 9 décembre 2026 à 12:26 UTC. Aucun site existant, paramètre, variable ou déploiement modifié ; le site TEST distinct reste à créer.
- Vitrine publique : non déployée.
- Aucune dépense engagée ; aucune branche payante créée.

## Résultats techniques du lot de compléments

| Élément | Réalisation locale | Raccordement TEST | Homologation restante |
|---|---|---|---|
| Provenance prospects / UTM | Formulaires, validation, capture première/dernière source et code campagne | Colonnes demandes/inscriptions/diagnostics + journal `prospect_attribution_events` | E2E avec campagne balisée, vérification et rapprochement des conversions |
| Assistance | Formulaire candidat, tickets, réponses, file admin et statuts | Tables `support_tickets` / `support_ticket_messages`, RLS et audit | Tests navigateur multi-comptes ; pièces jointes privées non réalisées |
| Vidéothèque | Catalogue admin, création/modification, lecture candidat par endpoint | `video_library`, RLS selon niveau d'accès et formation | Fournisseur non choisi ; aucune vidéo publiée ; lecture Android et mode veille à tester |
| Devoirs / évaluations | Création admin, publication, dépôt texte candidat, retour pédagogique | `homework_assignments` / `homework_submissions`, RLS et audit | Comptes réels de test, dépôt/retour E2E ; fichiers joints et barème non configurés |
| Moteur d'urgence | Gestion admin de campagne et décision d'éligibilité | RPC atomique, verrouillage de campagne, capacité plafonnée à 15 et anti-double attribution | Campagne inactive par défaut ; critères métier à confirmer ; test concurrent réel restant |
| Remise des services | Clôture PLAN-CADENAS/Moteur après note de remise ; Auscultation après paiement confirmé et note de remise | RPC `admin_complete_service_request_with_deliverable` et audit | Tester paiement confirmé / place gratuite, note de remise et affichage candidat ; téléchargement de fichier de livrable non raccordé |
| Remboursements / contestations | Demande candidat, file admin et transitions pending → approved/rejected → processed | Registre `payment_adjustment_requests`, références et notes de traitement | Aucune opération de remboursement automatique ; politique et preuves à valider par la Direction |
| Tableau de pilotage | Indicateurs demandes, inscriptions, paiements, assistance et sources | Endpoint admin authentifié | Données bornées à 5 000 lignes ; pagination/agrégation serveur et rapprochement conversion à terminer |
| Documents juridiques | Trois brouillons (mentions, confidentialité, CGU/CGV) | Sans publication en base | Identité juridique, durées, prestataires, formalités ARTCI et validation juridique obligatoires |
| Sauvegarde / continuité | Runbook de sauvegarde, restauration et rollback | Aucun test de restauration effectué | Sauvegarde réelle et exercice de restauration/rollback obligatoires |
| Mobile / accessibilité | Checklist de recette détaillée | Sans preuve de test appareil | Recette Android, réseau lent, clavier, contraste et performance à exécuter |

## Audit complémentaire de sécurité initial — 9 décembre, 10:40–10:45 UTC

Un audit des ACL, privilèges, fonctions et policies a révélé des risques supplémentaires. Les corrections ultérieures autorisées sont consignées dans le journal de remédiation ci-dessous et dans `docs/AUDIT_LECTURE_SEULE_SECURITE_2026-12-09_COMPLEMENT.md`.

- **PRODUCTION :** `authenticated` possède `TRUNCATE` sur `candidate_pre_registrations`, qui contient toujours 7 préinscriptions historiques. La policy RLS admin-only ne protège pas contre `TRUNCATE`. Deux fonctions SECURITY DEFINER sont exécutables par `authenticated` ; leurs définitions comportent des contrôles internes, mais les droits EXECUTE restent à revoir. La protection contre les mots de passe compromis est désactivée. Les policies `documents` et Storage `ls-premium` n’intègrent pas explicitement `profiles.access_mode = active`. Les cinq buckets examinés sont privés.
- **ACL par défaut :** `postgres` et `supabase_admin` accordent par défaut aux rôles clients des privilèges étendus sur les nouvelles tables ; les fonctions héritent également d’EXECUTE. Cette configuration doit être corrigée selon une matrice de droits avant de nouvelles migrations.
- **TEST :** droits `TRUNCATE` excessifs sur `announcements`, `lessons`, `premium_access`, `homework_assignments`, `homework_submissions`, `support_ticket_messages`, `support_tickets` et `video_library`. `anon` et `authenticated` ont aussi des droits directs trop larges sur `premium_access`.
- **Linter PRODUCTION :** 4 tables RLS sans policy mais sans grants clients directs, 2 alertes SECURITY DEFINER, 1 alerte Auth ; 8 FK sans index couvrant, 2 index inutilisés, 16 groupes de policies permissives multiples.
- **TEST :** 8 tables RLS sans policy, dont les accès directs clients sont absents ou confinés au schéma privé pour les journaux serveur. Ne pas ajouter de policy permissive pour faire disparaître l’avertissement.
- Les listes Edge Functions Supabase sont vides sur les deux projets. La connexion du compte Netlify a été confirmée via TinyFish à 12:26 UTC le 9 décembre. Aucun site existant, paramètre, variable ou déploiement n’a été modifié ; la création d’un site TEST distinct reste à faire.
- La proposition initiale `docs/remediation-pending/20261209_revoke_truncate_and_premium_grants.sql` a été dépassée par les corrections directes tracées dans `docs/remediation-applied/` ; ne pas la rejouer.

## Audit comparatif PRODUCTION / TEST — résultat important

Le rapprochement en lecture seule a révélé une divergence majeure : PRODUCTION possède 18 migrations et 15 tables publiques ; TEST en possède 31 et 24. Les 15 tables PRODUCTION ont RLS activée, mais les schémas de `announcements`, `courses`, `lessons`, `documents`, `inscriptions`, `payments`, `profiles`, `diagnostic_requests` et `premium_access` ne sont pas identiques. `premium_access.id` est UUID en PRODUCTION et bigint en TEST ; `payments.amount` est numeric en PRODUCTION et integer en TEST ; les noms des colonnes de cours/annonces et les contraintes de paiement divergent. Les buckets Storage sont également différents.

Les 7 préinscriptions et les 7 demandes d'Auscultation PRODUCTION sont toujours présentes. Le code ne doit donc pas être basculé en production par simple copie des migrations TEST. Le rapport détaillé est `docs/PRODUCTION_SCHEMA_DRIFT_AND_RECONCILIATION_2026-12-09.md`.

**Correction sécurité appliquée :** les politiques PRODUCTION de documents et du bucket `ls-premium` vérifient désormais le mode `active` pour les candidats. Le test E2E multi-comptes reste à exécuter.

## Supabase TEST après les migrations

- 33 migrations enregistrées au total dans l'historique du projet TEST.
- 21 fichiers SQL dans `docs/migrations-local-only/` ont été appliqués au projet TEST ; ne pas les rejouer.
- Les neuf tables des nouveaux modules sont vides à l'issue de la migration : aucun ticket, vidéo, devoir, campagne d'urgence, réservation, ajustement de paiement ou événement d'attribution n'a été créé pour de vrais candidats. Le contrôle RLS confirme `relrowsecurity=true` sur les neuf tables.
- La base PRODUCTION a été vérifiée en lecture seule : les 7 préinscriptions historiques sont toujours présentes.
- RLS activée sur les nouvelles tables. Les écritures de tickets sont réservées aux endpoints serveur (contrôle de propriétaire et limitation de débit) ; le rôle candidat ne peut pas insérer ni modifier directement les tickets/messages. Les tables de journal d'attribution, campagnes/réservations d'urgence et ajustements de paiement sont accessibles au serveur uniquement.
- Le contrôle linter antérieur n’avait pas identifié d’alerte critique nouvelle ; l’audit ACL approfondi décrit ci-dessus a ensuite révélé des risques de privilèges importants. L’index unique redondant `premium_access_user_document_key` a été supprimé sur TEST après vérification qu’il n’était pas l’index supportant la contrainte UNIQUE conservée `premium_access_user_id_document_id_key`. Le linter PRODUCTION recense 16 combinaisons de policies permissives multiples (notamment sur `announcements`, `courses`, `documents`, `inscriptions`, `lessons`, `payments` et `premium_access`). Les trois avertissements `multiple_permissive_policies` de TEST sur `announcements`, `courses` et `lessons` ont été consolidés après comparaison des conditions : le linter TEST ne les signale plus. Les 16 groupes PRODUCTION restent à analyser sans fusion mécanique. La policy vidéo et les policies nouvellement créées pour devoirs/vidéos ont été consolidées/optimisées. La suppression de l’index redondant est enregistrée comme migration TEST `20261209103216_drop_duplicate_premium_access_index`.
- Les 7 préinscriptions historiques de PRODUCTION ne sont pas concernées par les opérations TEST.

## Contrôles locaux

- `npm run check` : réussi.
- `npm test` : 115 tests réussis, 0 échec après le contrôle UX de la vitrine locale.
- `npm run build` : réussi ; configuration navigateur générée en mode `preview` déconnecté.

## Points bloquants avant déploiement

1. Créer le site Netlify TEST distinct, configurer les variables serveur TEST et vérifier le hostname avant le premier déploiement de recette.
2. Configurer les variables TEST et les comptes candidat/admin de recette.
3. Homologuer Auth/SMS, OTP 10 minutes, CAPTCHA/rate limits et Storage privé.
4. Homologuer les parcours complets : demande → paiement manuel → décision → droits → service → livrable ; support ; vidéo ; devoir ; ajustement de paiement.
5. Faire le test concurrent du Moteur d'urgence et valider les règles d'éligibilité, période et attribution.
6. Choisir le fournisseur vidéo sans coût non autorisé et vérifier la confidentialité des liens.
7. Obtenir les décisions métier listées dans `DECISIONS_DIRECTION_REGISTRE_2026-12-09.md`.
8. Valider juridiquement les documents et formalités de protection des données.
9. Tester une sauvegarde/restauration et le rollback Netlify.
10. Finaliser le rapprochement TEST/PRODUCTION table par table et obtenir l'autorisation spécifique pour le correctif mode veille PRODUCTION ; résoudre/justifier les alertes RLS restantes.

## Conclusion

Le périmètre local et le schéma TEST ont progressé : assistance, provenance, catalogue vidéo, devoirs, campagnes Moteur d'urgence, livrables, réexamen de paiements et indicateurs disposent désormais de structures et de parcours logiciels. **Cela ne signifie pas que le portail est prêt pour la production.** Le fournisseur vidéo, les règles métier non décidées, les comptes et SMS réels, la recette navigateur, les sauvegardes et la configuration du site Netlify TEST restent des conditions de sortie.


## Remédiation sécurité autorisée — 9 décembre 2026

Après autorisation explicite, les corrections ciblées suivantes ont été appliquées et vérifiées :

- PRODUCTION : privilèges structurels retirés sur `candidate_pre_registrations` pour `authenticated` ; le compte de contrôle confirme que `TRUNCATE`, `REFERENCES`, `TRIGGER` et `MAINTAIN` sont refusés. Les 7 préinscriptions historiques sont toujours présentes.
- PRODUCTION : politiques de lecture des documents et du bucket privé `ls-premium` conditionnées au mode `active` pour les candidats ; le personnel non-candidat conserve son accès antérieur aux documents non Premium et l’admin conserve son accès.
- TEST : privilèges structurels retirés des tables `public` et `private` pour `anon` et `authenticated` ; aucun privilège structurel résiduel n’est détecté. Les trois avertissements de policies SELECT multiples ont aussi été éliminés par consolidation à équivalence conservée.
- TEST : `premium_access` ne permet plus aux rôles clients d’écrire ; `authenticated` conserve `SELECT` seulement et `anon` n’a aucun droit.
- PRODUCTION et TEST : ACL par défaut du rôle propriétaire `postgres` corrigées pour les nouvelles tables et fonctions. Les tables applicatives inventoriées sont toutes détenues par `postgres`.

Limites restantes : ACL par défaut `supabase_admin` non modifiables avec les droits SQL disponibles ; protection Auth contre mots de passe compromis encore désactivée (réglage Dashboard manuel) ; deux avertissements SECURITY DEFINER intentionnels à justifier ; test E2E multi-comptes mode veille à faire ; Netlify connecté mais site TEST non créé ; aucun déploiement. Détails : `docs/AUDIT_LECTURE_SEULE_SECURITE_2026-12-09_COMPLEMENT.md`. Scripts de traçabilité (déjà appliqués, ne pas rejouer) : `docs/remediation-applied/`.


## Audit et corrections de la vitrine locale — 9 décembre 2026, 12:50 UTC

- Périmètre strictement local : la vitrine publiée n’a pas été ouverte ni auditée.
- Anomalies corrigées : bannière de développement qui s’affichait avant le doctype, doublon du lien « Demande d’inscription », CTA d’inscription insuffisamment prioritaire et bouton de menu mobile sans type explicite/liaison `aria-controls`.
- `npm run check` : réussi sur les scripts et 49 fonctions Netlify.
- `npm test` : 115/115 réussis.
- `npm run build` : réussi ; `candidate-config.js` généré en mode preview déconnecté.
- Contrôles HTML : 44 identifiants uniques sur la vitrine, 181 sur l’espace candidat ; aucune ressource locale manquante ; aucun lien externe `target=_blank` sans `noopener`/`noreferrer` ; aucun bouton sans type ; aucun secret Supabase dans les assets publics.
- Aucune modification Supabase, aucun changement de configuration Netlify, aucun déploiement.
- La configuration du site Netlify TEST distinct et les variables TEST restent la prochaine étape.
