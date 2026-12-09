> **Mise à jour :** ce document est un instantané historique antérieur au lot de compléments du 9 décembre. Pour l’état courant, les migrations (30 au total), les 49 fonctions et les 108 tests, consulter `docs/ETAT_EXECUTION_PLAN_MAITRE_2026-12-09.md` et `docs/DEPLOIEMENT_MIGRATIONS_TEST_2026-12-09.md`.

# État de livraison — 9 décembre 2026

- Copie locale isolée de développement : parcours de services et fonctions préparés.
- Base Supabase TEST `efwkgksgpcwjcjbzwtia` : huit migrations appliquées et vérifiées.
- Supabase PRODUCTION `gsjuduwnqnrpaxrekiwc` : non modifiée.
- Fonctions Netlify : 28 endpoints applicatifs dans `netlify/functions/`, modules communs dans `netlify/shared/`.
- Vitrine et espace candidat : mode aperçu déconnecté par défaut ; connexion au projet TEST conditionnée à la configuration de build de recette.
- Services : inscription, Auscultation, PLAN-CADENAS, Moteur d'urgence, Premium/Coffre-fort, paiements manuels, annonces, cours/leçons, exercices et bibliothèque documentaire intégrés dans la copie locale.
- Boutique : lien externe Chariow.
- Paiements automatiques opérateurs : non homologués et désactivés ; seuls les paiements déclarés avec justificatif et vérifiés manuellement sont prévus.
- Vérifications locales : `npm run check` réussi, `npm test` 83/83 réussi, `npm run build` réussi en mode preview déconnecté.
- Vérifications Supabase : scénarios SQL transactionnels réussis, puis rollback et nettoyage des données synthétiques.
- Recette réelle Auth/SMS, comptes candidat/admin, upload Storage, validation par interface, URLs signées et parcours complet : non effectuée.
- Netlify : connexion non confirmée, aucun déploiement.
- Aucun secret réel, candidat réel ou paiement réel utilisé.

**Statut : copie locale techniquement validée et base TEST migrée ; services non encore homologués en conditions réelles et portail non prêt à l'ouverture publique.**

Voir `docs/ETAT_FINALISATION_SERVICES_2026-12-09.md` pour la matrice de service et les conditions de mise en service.
