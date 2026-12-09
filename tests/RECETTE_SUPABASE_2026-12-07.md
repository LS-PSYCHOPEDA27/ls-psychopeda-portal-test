# Recette effectuée sur LS-PSYCHOPEDA-TEST

Projet Supabase de test : `efwkgksgpcwjcjbzwtia` (eu-west-2, ACTIVE_HEALTHY).
Projet principal : non utilisé. Netlify production : non touché.

## Migrations réellement appliquées au projet de test
1. `lsps_payments_access_test_v1`
2. `lsps_private_storage_and_veille_guard_v1`
3. `lsps_admin_payment_verification_service_only_v1`
4. `lsps_lockdown_and_index_tuning_v1`

## Tests transactionnels réussis
- Avant paiement : aucun accès payant.
- Paiement confirmé 10 000 XOF : niveau `partial`.
- Mode `veille` : niveau d'accès `none`.
- Paiement confirmé cumulé 20 000 XOF : niveau `full`.
- Validation administrative : acceptée avec journal d'audit.
- Compte candidat : validation administrative refusée.
- Rate limit : 3e tentative bloquée pour une limite de 2.
- Idempotence : rejeu de même clé/demande reconnu sans créer une nouvelle opération.
- RLS documents : 2 documents visibles en niveau partiel (gratuit + partiel), aucun document visible en mode veille.
- Stockage : buckets `payment-proofs` et `premium-documents` privés.

Les jeux d'essai ont été exécutés dans des transactions annulées (`ROLLBACK`). Aucun dossier réel ni paiement réel n'a été créé.

## Réserves avant production
- Les appels réels Wave/MTN ne sont pas testés : aucun secret ni paiement réel n'a été utilisé.
- Orange Money n'est pas intégré dans la fonction de vérification opérateur archivée.
- L'upload réel du justificatif manuel et son parcours candidat doivent encore être branchés et testés avec un fichier de test.
- Le code `admin-verify-payment.mjs` est préparé, mais n'a pas été déployé sur Netlify ni exécuté contre un compte Auth de recette.
- Les règles 10k/20k sont provisoires et doivent être reliées aux tarifs et soldes exacts de chaque formation avant production.
- Les documents Storage de recette n'ont pas été téléchargés via un client Auth ; les politiques SQL ont été créées mais le test HTTP Storage reste à faire.

## Décision
Base de recette raccordée côté SQL, contrôles essentiels validés. **Pas encore prêt pour production**. Aucun merge, déploiement ou changement de projet principal autorisé ou effectué.
- RPC administrative publique : exécution refusée aux rôles `anon` et `authenticated`, autorisée à `service_role` ; validation et audit testés avec rollback.
- Supabase Security/Performance/Health advisors après corrections : aucun problème signalé au niveau warning ou supérieur ; les contrôles sont marqués complets.
