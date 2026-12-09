# Décision de validation — Paiements LS-PSYCHOPEDA

Date : 7 décembre 2026
Périmètre : recette et fonctionnement opérationnel du portail LS-PSYCHOPEDA.

## Décision

Le **circuit de paiement manuel est validé comme mode opérationnel suffisant pour encaisser les frais de formation**. La vérification de l'automatisation par les opérateurs n'est pas une condition préalable à cette validation.

Le parcours manuel attendu est :
1. Le candidat effectue son paiement par le moyen communiqué par LS-PSYCHOPEDA.
2. Il transmet la référence et/ou la preuve de paiement.
3. L'équipe administrative contrôle la preuve et le montant.
4. Un administrateur confirme ou rejette le paiement.
5. Les droits d'accès sont recalculés selon les montants confirmés : 10 000 F CFA pour l'accès partiel et 20 000 F CFA pour l'accès complet, sous réserve du statut actif du candidat.
6. Le mode « veille » bloque les téléchargements et l'accès aux contenus protégés.

## Statut à afficher sur toutes les lignes de suivi

| Ligne de suivi | Statut retenu | Précision |
|---|---|---|
| Encaissement manuel | VALIDÉ | Circuit utilisable pour recevoir les frais |
| Transmission de preuve / référence | VALIDÉ AU NIVEAU DU PROCESSUS | Le contrôle opérationnel de l'interface et du stockage reste dans la recette applicative |
| Vérification administrative | VALIDÉE EN RECETTE SQL | La fonction de validation serveur et le journal d'audit ont été testés sur la base isolée |
| Déblocage après paiement confirmé | VALIDÉ EN RECETTE SQL | Seuils de 10 000 / 20 000 F CFA testés |
| Blocage en mode veille | VALIDÉ EN RECETTE SQL | Le contrôle d'accès aux documents a été testé |
| Paiement automatisé opérateur | NON VÉRIFIÉ / NON BLOQUANT | Les callbacks et confirmations opérateur ne sont pas déclarés opérationnels |
| Wave / MTN / Orange Money automatisés | NON VÉRIFIÉS | À tester ultérieurement en environnement sandbox opérateur |

## Règle de communication

Ne pas présenter l'automatisation comme testée ou active. Ne pas bloquer le lancement du circuit manuel au seul motif que l'automatisation n'est pas vérifiée. Le statut global « Paiements » peut être marqué **VALIDÉ — CIRCUIT MANUEL**, avec la réserve explicite **Automatisation non vérifiée**.

## Limites de cette décision

Cette décision ne vaut pas autorisation de déployer en production, ni preuve d'un test de paiement réel. Elle ne confirme pas la conformité contractuelle ou financière des comptes opérateurs. La validation concerne le processus manuel et les tests SQL exécutés sur le projet Supabase isolé `LS-PSYCHOPEDA-TEST`.
