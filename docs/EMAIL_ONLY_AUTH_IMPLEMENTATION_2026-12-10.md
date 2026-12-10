# LS-PSYCHOPEDA — bascule vers l’identité e-mail
Date : 10 décembre 2026
Cible de recette : dépôt `LS-PSYCHOPEDA27/ls-psychopeda-portal-test`, branche `feat/email-only-auth`, Supabase TEST `efwkgksgpcwjcjbzwtia`.

## Politique appliquée dans le code de recette
- Création de compte : nom et prénoms, e-mail, mot de passe, confirmation du mot de passe. Aucun numéro de téléphone dans ce formulaire.
- Confirmation du compte : code e-mail Supabase Auth (`verifyOtp`, type `signup`).
- Connexion : e-mail + mot de passe.
- Exercices quotidiens : liste, quota, soumission et correction réservés à une session e-mail confirmée et à un profil candidat/admin actif.
- Les demandes de service imposent un e-mail valide. Le téléphone conservé sur certains formulaires est uniquement un moyen de contact, jamais un identifiant ou un facteur d’authentification.
- Les demandes publiques, Auscultations, tickets et réponses d’assistance, justificatifs de paiement, demandes de réexamen et remises de devoirs sont ajoutés à la file sécurisée `email_notification_outbox`, destinataires : `ls-psychopeda.contact@gmail.com` et `agnimeladouaikpajb8@gmail.com`.

## Fichiers de code touchés
- `site/espace-candidat.html`
- `site/candidate-portal.js`
- `site/index.html`
- `site/public-exercises.js`
- `site/public-service-request.js`
- `netlify/functions/candidate-list-service-requests.mjs`
- `netlify/functions/candidate-request-payment-adjustment.mjs`
- `netlify/functions/candidate-submit-homework.mjs`
- `netlify/functions/submit-manual-payment.mjs`
- `netlify/shared/candidate-auth.mjs`
- `netlify/shared/daily-exercise-auth.mjs`
- `netlify/shared/service-request-contract.mjs`
- `netlify/shared/support-ticket-contract.mjs`
- `netlify/shared/email-notifications.mjs`
- `netlify/functions/activate-candidate-account.mjs`
- `netlify/functions/daily-exercise-request-otp.mjs` (endpoint SMS retiré, réponse 410)
- `netlify/functions/daily-exercise-list.mjs`
- `netlify/functions/submit-diagnostic.mjs`
- `netlify/functions/submit-service-request.mjs`
- `netlify/functions/submit-support-ticket.mjs`
- `netlify/functions/candidate-reply-support-ticket.mjs`
- `tests/service-request.test.mjs`, `package.json`

## Tables Supabase TEST concernées
- `profiles` : ajout de `email`, synchronisation initiale depuis `auth.users`, index unique insensible à la casse ; trigger qui exige un e-mail valide pour chaque nouveau profil et synchronise les changements d’e-mail Auth.
- `candidate_service_requests` : e-mail exigé sur les nouvelles insertions/modifications du champ e-mail.
- `diagnostic_requests` : e-mail ajouté et obligatoire sur les nouvelles demandes ; téléphone de contact rendu facultatif.
- `support_tickets` : e-mail ajouté et obligatoire sur les nouvelles demandes.
- `support_ticket_messages` : `sender_email` ajouté et obligatoire pour les messages envoyés par un candidat.
- `email_notification_outbox` : file existante réutilisée ; aucune exposition publique ajoutée.

Les colonnes téléphone historiques ne sont pas supprimées afin de préserver les dossiers déjà enregistrés. Elles ne sont plus utilisées pour authentifier un candidat.

Deuxième migration appliquée au projet TEST : `require_profile_email_for_new_accounts` (voir `docs/migrations-applied-test/20261210_require_profile_email_for_new_accounts.sql`). Troisième migration : révocation des droits RPC publics sur les fonctions de trigger d’e-mail (voir `docs/migrations-applied-test/20261210_lock_profile_email_trigger_function_permissions.sql`).\n\n## Edge Functions Supabase TEST déployées / déjà compatibles
- `daily-exercise-list` v2 : accès protégé par e-mail vérifié et profil actif.
- `daily-exercise-submit` v3, `daily-exercise-quota` v3, `daily-exercise-correction` v3 : vérification e-mail et contrôle du profil actif.
- `submit-diagnostic` v4 : e-mail vérifié ; téléphone de contact facultatif.
- `activate-candidate-account` v4 et `candidate-portal-api` v4 : parcours déjà fondés sur l’e-mail vérifié.
- `request-candidate-otp` v2 et `daily-exercise-request-otp` v2 : désactivés (HTTP 410), aucune authentification SMS.

## Configuration externe restant à confirmer
1. Dans Supabase Auth, confirmations e-mail activées et modèle de message OTP configuré avec la variable `{{ .Token }}` (code, pas lien magique).
2. Dans les secrets de l’Edge Function `dispatch-email-notifications`, `RESEND_API_KEY` et `RESEND_FROM_EMAIL` doivent être configurés avec une adresse d’expéditeur vérifiée. Sans cela, les notifications restent en attente dans l’outbox.
3. Effectuer un essai réel avec une adresse de test contrôlée : inscription, réception OTP, validation, connexion, demande et réception aux deux boîtes.

Aucune modification de Supabase PRODUCTION, aucune suppression de comptes/dossiers et aucun déploiement de la branche sur le site actif ne sont inclus dans cette livraison de recette.
