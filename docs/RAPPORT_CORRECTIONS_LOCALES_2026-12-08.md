# Rapport — corrections locales isolées du 8 décembre 2026

## Périmètre
Copie enrichie par les corrections complémentaires du 9 décembre 2026 ; voir `ETAT_PREPARATION_DEPLOIEMENT_2026-12-09.md` pour le rapport complet.

Copie de travail issue de `LS_PSYCHOPEDA_TEST_WORKING_COPY_2026-12-08.zip`, isolée dans `/tmp/ls-psychopeda-correction-isolee-2026-12-08`.
Aucune connexion réseau à Supabase n'a été effectuée pendant les tests. Les appels réseau des tests de fonctions sont simulés avec `fetch` intercepté.

## Fichiers modifiés
- `site/candidate-portal.js`
- `site/espace-candidat.html`
- `netlify/functions/submit-manual-payment.mjs`
- `netlify/functions/admin-list-payments.mjs`
- `netlify/functions/admin-verify-payment.mjs`
- `netlify/shared/manual-payment-contract.mjs` (nouveau contrat partagé)
- `package.json`
- `tests/manual-payment-flow.test.mjs`
- `tests/manual-payment-contract.test.mjs` (nouveau)
- `tests/manual-payment-handler.test.mjs` (nouveau)
- `netlify.toml` et `site/candidate-config.js` (ajouts du 9 décembre)

## Corrections réalisées
1. Le total de scolarité affiché inclut les types `tuition` et `scolarite`, tous deux utilisés par les règles SQL auditées.
2. Suppression du code d'inscription OTP inatteignable après le blocage explicite de création de compte. La création de compte reste suspendue tant que l'éligibilité ne peut pas être vérifiée.
3. Le formulaire n'envoie le montant que pour la scolarité.
4. Auscultation désactivée dans le formulaire manuel, car `payments` ne possède pas de colonne `diagnostic_request_id` permettant de rattacher le règlement à une demande diagnostique.
5. Centralisation des services, types de paiement, moyens autorisés et validations dans `manual-payment-contract.mjs`.
6. La fonction de dépôt vérifie le JWT, l'identité UUID, le rôle candidat, le dossier Storage et le numéro du profil.
7. L'insertion dans `payments` ne transmet que les colonnes confirmées : `user_id`, `amount`, `method`, `reference`, `status`, `payment_type`, `proof_path`, `submitted_at`.
8. La référence utilisateur est conservée dans la colonne `reference` disponible. Aucun champ de référence secondaire non présent n'est supposé.
9. Détection best-effort d'une déclaration déjà en attente pour le même candidat, service, montant et référence.
10. La file administrative lit les colonnes disponibles de `payments`, puis enrichit les lignes à partir de `profiles`.
11. Le motif de rejet est désormais obligatoire dans l'endpoint administratif.
12. Les tests de contrat et de handlers ont été ajoutés.
13. Le code partagé a été déplacé hors de `netlify/functions/` pour éviter l’exposition involontaire de modules comme endpoints.
14. Le bouton Administration, les champs de création de compte, les fenêtres de consultation de documents et le formulaire Auscultation ont été corrigés/neutralisés selon le contrat disponible.

## Résultats des contrôles
- `npm run check` : réussi.
- `npm test` : 32 tests réussis, 0 échec après les contrôles complémentaires du 9 décembre.
- Les tests des handlers sont simulés et ne constituent pas une recette d'intégration.

## Limites restantes avant raccordement Supabase TEST
- La détection de doublon est non atomique : le schéma actuel ne fournit pas de mécanisme d'idempotence disponible. Elle ne protège pas complètement contre deux requêtes concurrentes. Ne pas considérer cette version prête pour la production.
- Les valeurs de `payment_type` doivent encore être confirmées contre les contraintes SQL réellement installées, même si elles correspondent aux valeurs de domaine documentées dans la copie.
- La fonction SQL `admin_verify_payment` et ses privilèges doivent être testés sur le projet TEST, sans appeler la production.
- RLS/Storage doivent être validés avec un compte candidat et un compte administrateur de test.
- Le parcours Auscultation doit être raccordé à une demande authentifiée avant réactivation.
- L'inscription/éligibilité du candidat n'est pas implémentée : création de compte suspendue.
- Le verrouillage serveur du mode veille et des documents de cours reste un contrôle séparé ; l'interface seule ne vaut pas protection.
- Aucun test ne valide le flux réel de téléversement Storage, l'Auth Supabase, les RPC ou les paiements opérateurs.

## Interdictions respectées
Aucune modification Supabase (TEST ou production), aucune modification Netlify, aucun déploiement, aucune modification de la copie source originale. Aucun secret réel n'a été utilisé.

## Décision
La copie peut passer à une revue locale du diff et à la préparation du plan de raccordement TEST. Elle n'est pas encore homologuée pour une recette intégrée ni pour une publication.
