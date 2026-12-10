# Matrice de migration Netlify → Supabase Edge — TEST

Date : 10 décembre 2026

Les 49 sources Netlify ci-dessous restent conservées dans `netlify/functions/` comme historique jusqu'à homologation. Les noms Edge désignent les fonctions actives dans le projet Supabase TEST `efwkgksgpcwjcjbzwtia`. Les actions de `candidate-portal-api` sont des routes `?action=...` de la fonction agrégée.

| # | Source Netlify | Destination Supabase TEST |
|---:|---|---|
| 1 | `activate-candidate-account` | `activate-candidate-account` |
| 2 | `admin-dashboard-metrics` | `admin-dashboard-metrics` |
| 3 | `admin-grant-premium-access` | `admin-grant-premium-access` |
| 4 | `admin-list-announcements` | `admin-list-announcements` |
| 5 | `admin-list-courses` | `admin-list-courses` |
| 6 | `admin-list-daily-exercises` | `admin-list-daily-exercises` |
| 7 | `admin-list-diagnostic-requests` | `admin-list-diagnostic-requests` |
| 8 | `admin-list-homework` | `admin-list-homework` |
| 9 | `admin-list-inscriptions` | `admin-list-inscriptions` |
| 10 | `admin-list-payment-adjustments` | `admin-list-payment-adjustments` |
| 11 | `admin-list-payments` | `admin-list-payments` |
| 12 | `admin-list-premium-options` | `admin-list-premium-options` |
| 13 | `admin-list-service-requests` | `admin-list-service-requests` |
| 14 | `admin-list-support-tickets` | `admin-list-support-tickets` |
| 15 | `admin-list-urgent-engine` | `admin-list-urgent-engine` |
| 16 | `admin-list-videos` | `admin-list-videos` |
| 17 | `admin-return-homework` | `admin-return-homework` |
| 18 | `admin-review-urgent-engine-reservation` | `admin-review-urgent-engine-reservation` |
| 19 | `admin-update-diagnostic-request` | `admin-update-diagnostic-request` |
| 20 | `admin-update-inscription` | `admin-update-inscription` |
| 21 | `admin-update-payment-adjustment` | `admin-update-payment-adjustment` |
| 22 | `admin-update-service-request` | `admin-update-service-request` |
| 23 | `admin-update-support-ticket` | `admin-update-support-ticket` |
| 24 | `admin-upsert-announcement` | `admin-upsert-announcement` |
| 25 | `admin-upsert-course` | `admin-upsert-course` |
| 26 | `admin-upsert-daily-exercise` | `admin-upsert-daily-exercise` |
| 27 | `admin-upsert-homework` | `admin-upsert-homework` |
| 28 | `admin-upsert-lesson` | `admin-upsert-lesson` |
| 29 | `admin-upsert-urgent-engine-campaign` | `admin-upsert-urgent-engine-campaign` |
| 30 | `admin-upsert-video` | `admin-upsert-video` |
| 31 | `admin-verify-payment` | `admin-verify-payment` |
| 32 | `candidate-list-homework` | `candidate-portal-api?action=candidate-list-homework` |
| 33 | `candidate-list-payment-adjustments` | `candidate-portal-api?action=candidate-list-payment-adjustments` |
| 34 | `candidate-list-service-requests` | `candidate-list-service-requests` |
| 35 | `candidate-list-support-tickets` | `candidate-portal-api?action=candidate-list-support-tickets` |
| 36 | `candidate-list-videos` | `candidate-portal-api?action=candidate-list-videos` |
| 37 | `candidate-reply-support-ticket` | `candidate-portal-api?action=candidate-reply-support-ticket` |
| 38 | `candidate-request-payment-adjustment` | `candidate-portal-api?action=candidate-request-payment-adjustment` |
| 39 | `candidate-submit-homework` | `candidate-portal-api?action=candidate-submit-homework` |
| 40 | `daily-exercise-correction` | `daily-exercise-correction` |
| 41 | `daily-exercise-list` | `daily-exercise-list` |
| 42 | `daily-exercise-quota` | `daily-exercise-quota` |
| 43 | `daily-exercise-request-otp` | `daily-exercise-request-otp` |
| 44 | `daily-exercise-submit` | `daily-exercise-submit` |
| 45 | `public-list-announcements` | `public-list-announcements` |
| 46 | `submit-diagnostic` | `submit-diagnostic` |
| 47 | `submit-manual-payment` | `submit-manual-payment` |
| 48 | `submit-service-request` | `submit-service-request` |
| 49 | `submit-support-ticket` | `candidate-portal-api?action=submit-support-ticket` |

## Contrôles d'intégration

- Scan des 9 fichiers JavaScript/HTML de `site/` sur la branche : aucune référence `/.netlify/functions/` restante.
- Le portail candidat et les deux modules publics sont raccordés aux URLs Edge Supabase ; la clé publishable est utilisée côté navigateur, jamais une clé serveur.
- Les fonctions Edge d'administration authentifient le JWT et vérifient `profiles.role = admin` côté serveur.
- Les RPC déjà utilisées pour les transitions d'inscription, paiement, livraison de livrables, accès Premium et réservations urgentes sont conservées.

## État de validation

La correspondance des 49 sources est établie et les 43 fonctions Edge sont actives sur Supabase TEST. Cela ne vaut pas homologation fonctionnelle : le workflow GitHub Actions du dernier commit est en attente, la clé publishable GitHub Actions est absente, les secrets spécifiques au parcours OTP d'exercices doivent être vérifiés et la recette métier complète reste à effectuer.

Aucune suppression des sources Netlify, aucune publication Pages, aucune fusion de PR et aucune action sur Supabase PRODUCTION ne sont autorisées dans cette tranche.
