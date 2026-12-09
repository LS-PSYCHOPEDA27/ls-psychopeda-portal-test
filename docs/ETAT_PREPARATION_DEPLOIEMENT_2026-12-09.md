> **Mise à jour :** ce document est un instantané historique antérieur au lot de compléments du 9 décembre. Pour l’état courant, les migrations (30 au total), les 49 fonctions et les 108 tests, consulter `docs/ETAT_EXECUTION_PLAN_MAITRE_2026-12-09.md` et `docs/DEPLOIEMENT_MIGRATIONS_TEST_2026-12-09.md`.

# État de préparation au déploiement — 9 décembre 2026

## Décision

La copie locale de développement contient les parcours des services, les fonctions Netlify, les écrans candidat/administrateur et les migrations appliquées au projet Supabase TEST. Elle a passé les contrôles syntaxiques, les tests automatisés et le build local. **Elle n'est pas encore homologuée pour les candidats réels** : le raccordement Netlify, le fournisseur SMS, les comptes de recette et les tests navigateur de bout en bout restent à réaliser.

## État confirmé

- `npm run check` : réussite.
- `npm test` : 83 tests réussis, 0 échec.
- `npm run build` : réussite ; build exécuté en mode `preview` déconnecté par défaut.
- 28 fonctions Netlify présentes dans `netlify/functions/` ; les helpers partagés sont dans `netlify/shared/` et les fonctions automatiques/non homologuées restent hors du dossier publié.
- Huit migrations appliquées et vérifiées sur Supabase TEST `efwkgksgpcwjcjbzwtia`.
- Les tests SQL transactionnels ont couvert demandes, inscription, paiement, seuils d'accès, séparation des formations, mode veille, documents et Storage ; les transactions ont été annulées et les données synthétiques nettoyées.
- Aucun changement Netlify ni déploiement effectué.
- Supabase PRODUCTION `gsjuduwnqnrpaxrekiwc` n'a reçu aucune modification.

## Services intégrés dans la copie locale

- Inscription candidat avec demande préalable, OTP, activation et validation administrative.
- Paiement manuel avec justificatif, contrôle serveur, validation/rejet et journal administratif.
- Scolarité partielle ou complète avec accès par formation.
- Auscultation : demande authentifiée, paiement lié et suivi administratif.
- PLAN-CADENAS, Moteur d'urgence, Guides Premium et Coffre-fort : demande, paiement manuel lié et suivi ; l'attribution Premium est explicite par document.
- Annonces, cours, leçons, exercices quotidiens et bibliothèque documentaire privée.
- Boutique : lien externe Chariow.

Les détails et limites par service figurent dans `docs/ETAT_FINALISATION_SERVICES_2026-12-09.md`.

## Limites qui empêchent encore la mise en service publique

1. Netlify n'est pas encore confirmé comme connecté ; aucun site de recette n'a été inspecté ni déployé.
2. Variables serveur et configuration navigateur doivent pointer exclusivement vers Supabase TEST sur le site de recette.
3. Fournisseur SMS Supabase TEST, expiration OTP (objectif 10 minutes) et protection anti-abus doivent être configurés et vérifiés.
4. Aucun compte candidat ni compte administrateur de recette persistant n'existe actuellement en TEST ; aucun Auth user n'était présent au dernier contrôle.
5. Les tests réels SMS, dépôt de justificatif Storage, validation via tableau de bord, liens signés et mode veille restent à faire dans le navigateur.
6. Les QCM de départ sont des brouillons non publiés et doivent être relus par la Direction pédagogique.
7. Le Moteur d'urgence ne doit pas promettre une disponibilité des 15 places sans compteur/réservation effectif et procédure de délivrance.
8. Les paiements automatiques Wave/MTN/Orange Money ne sont pas homologués ; les méthodes affichées dans le circuit manuel impliquent justificatif et validation humaine.
9. Les livrables et procédures de traitement après paiement doivent être définis pour PLAN-CADENAS, Moteur d'urgence et services Premium.

## Variables Netlify de recette

Configurer dans les paramètres du site de recette, sans transmettre les secrets dans le chat :

- `SUPABASE_URL` : URL du projet TEST.
- `SUPABASE_SECRET_KEY` (ou clé `service_role` legacy) : côté serveur uniquement.
- `ALLOWED_ORIGINS` : origine exacte du site de recette et origine locale de test si nécessaire.
- `PUBLIC_SITE_URL` : URL HTTPS du site de recette.
- `SUPABASE_ENVIRONMENT=test`.
- `SUPABASE_PROJECT_REF=efwkgksgpcwjcjbzwtia`.
- `PUBLIC_SUPABASE_URL` et `PUBLIC_SUPABASE_PUBLISHABLE_KEY` : côté navigateur, TEST seulement.
- `PAYMENT_MODE=mock` pour les essais ; aucun paiement réel.
- `RATE_LIMIT_PEPPER`, `PAYMENT_ACCESS_TOKEN_SECRET`, `DAILY_EXERCISE_HMAC_SECRET` et les autres secrets serveur requis par `.env.example`.
- `DAILY_EXERCISE_CORRECTION_DELAY_MINUTES` : valeur pédagogique à confirmer avant publication.

Ne jamais exposer la clé serveur dans le navigateur ni utiliser la référence de production dans le build de recette.

## Séquence restante

**Ordre directeur actualisé :** le registre complet est `docs/MASTER_PLAN_COMPLETUDE_AVANT_DEPLOIEMENT_2026-12-09.md`. Il prévaut pour l'ordre de traitement des oublis et des validations. Les étapes ci-dessous sont donc réorganisées par dépendance :

1. Geler et inventorier la copie locale ; conserver l'archive et le manifeste.
2. Obtenir les décisions métier bloquantes (tarifs par formule, rôles, remboursements, livrables, 15 places Moteur d'urgence, conservation et règles pédagogiques).
3. Compléter localement les modules absents/insuffisamment couverts : vidéothèque, provenance des prospects, assistance/tickets, remboursements, statistiques, cadre légal, sauvegarde et continuité.
4. Terminer l'audit comparatif TEST/PRODUCTION et la revue de sécurité ; ne modifier aucune base pendant cette revue.
5. Connecter Netlify et préparer un site de recette distinct relié exclusivement à Supabase TEST.
6. Configurer SMS/OTP, comptes de recette, variables et paiement simulé.
7. Réaliser la recette intégrée candidat/admin/services/accès/documents/veille et les tests négatifs.
8. Corriger les anomalies et rejouer `npm run check`, `npm test` et `npm run build`.
9. Préparer sauvegarde, restauration, rollback et dossier de release PRODUCTION.
10. Obtenir les autorisations explicites de migration PRODUCTION puis de déploiement public, séparément.


## Verrous

Aucun secret réel n'a été utilisé dans le build local. Aucun dossier candidat réel n'a été utilisé. Aucun changement Supabase PRODUCTION, aucun changement Netlify et aucun déploiement n'ont été effectués.
