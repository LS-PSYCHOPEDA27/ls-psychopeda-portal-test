# Audit GitHub / API Supabase — tableaux de bord candidat et administrateur

Date : 12 décembre 2026  
Dépôt : `LS-PSYCHOPEDA27/ls-psychopeda-portal-test`  
Branche : `fix/email-only-service-requests`  
Commit audité : `1605ad90fd7cd704139689489468bafbbff2cc90`  
Projet Supabase TEST attendu : `efwkgksgpcwjcjbzwtia`

## Gouvernance

- Audit et suivi limités au dépôt et à l'environnement TEST.
- Aucun accès ni changement Supabase PRODUCTION (`gsjuduwnqnrpaxrekiwc`).
- PR n°13 : reste ouverte, brouillon et non fusionnée.
- Aucune ouverture des inscriptions réelles.
- Les comptes, paiements et dossiers de recette doivent être fictifs.
- Les tarifs CAFOP et INFAS doivent distinguer **20 000 F CFA de scolarité** et **2 000 F CFA de frais d'inscription**. Le montant de scolarité ne comprend pas les frais d'inscription.

## 1. Fichiers GitHub lus

| Fichier | Objet vérifié |
|---|---|
| `site/espace-candidat.html` | Formulaires d'authentification, espace candidat et interface d'administration |
| `site/candidate-portal.js` | Auth Supabase, lectures de tables, appels des endpoints candidat et admin |
| `site/public-service-request.js` | Soumission de demande publique à l'Edge Function Supabase |
| `site/public-exercises.js` | Session e-mail, quota, soumission et consultation de correction |
| `site/candidate-config.js` | Configuration actuellement déconnectée par défaut |
| `site/candidate-domain.js` | Fonctions de domaine du portail |
| `supabase/migrations/20261211210000_email_auth_profile_sync.sql` | Synchronisation du profil à partir de Supabase Auth e-mail |
| `supabase/migrations/20261212100000_email_only_public_service_requests.sql` | E-mail obligatoire et téléphone nullable pour les demandes publiques |
| `docs/ETAT_FINALISATION_TEST_AUTH_EMAIL_NOTIFICATIONS_2026-12-12.md` | État antérieur de finalisation et dépendances backend |
| `docs/PLAN_RECETTE_OPERATIONNELLE_TABLEAUX_BORDS_TEST_2026-12-12.md` | Plan de recette en huit étapes |
| `docs/ETAT_RACCORDEMENT_SCHEMA_TEST_2026-12-08.md` | État du schéma TEST et réserves RLS/droits |
| `tests/MIGRATIONS_APPLIQUEES.md` | Historique des migrations TEST consigné dans le dépôt |
| `tests/frontend-default-disconnected.test.mjs` | Tests de séparation de configuration |
| `tests/service-request.test.mjs` | Tests du contrat public historique Netlify |
| `tests/daily-exercise-engine.test.mjs` | Tests du moteur historique, encore fondés sur OTP téléphone |
| `tests/account-admin.test.mjs` | Tests historiques d'administration et d'activation |
| `package.json` | Scripts de vérification/build/test |

Le relevé de l'arbre GitHub de cette branche ne montre aucun chemin `supabase/functions/**`. Les Edge Functions invoquées directement par le navigateur ne sont donc pas disponibles dans ce dépôt pour une revue de leur code serveur.

## 2. Tables Supabase lues directement par le frontend

Les tables explicitement utilisées par `site/candidate-portal.js` comprennent :

- `profiles`
- `inscriptions`
- `payments`
- `courses`
- `lessons`
- `documents`
- `diagnostic_requests`
- `announcements`

D'autres fonctions serveur et écrans utilisent notamment les dossiers de services, les ajustements de paiement, les devoirs/remises, les vidéos, les exercices quotidiens, les options Premium et les tickets d'assistance. Leur schéma et leurs politiques effectives doivent être établis à partir des Edge Functions TEST et des définitions SQL actives.

## 3. Endpoints Edge Functions recensés dans le JavaScript

### Candidat / public

- `submit-diagnostic`
- `submit-manual-payment`
- `submit-service-request`
- `candidate-list-service-requests`
- `candidate-list-payment-adjustments`
- `candidate-request-payment-adjustment`
- `candidate-list-homework`
- `candidate-submit-homework`
- `candidate-list-videos`
- `candidate-list-support-tickets`
- `candidate-reply-support-ticket`
- `submit-support-ticket`
- `daily-exercise-list`
- `daily-exercise-quota`
- `daily-exercise-submit`
- `daily-exercise-correction`

### Administration

- `admin-dashboard-metrics`
- `admin-list-payments`
- `admin-verify-payment`
- `admin-list-service-requests`
- `admin-update-service-request`
- `admin-list-diagnostic-requests`
- `admin-update-diagnostic-request`
- `admin-list-inscriptions`
- `admin-update-inscription`
- `admin-list-payment-adjustments`
- `admin-update-payment-adjustment`
- `admin-list-daily-exercises`
- `admin-upsert-daily-exercise`
- `admin-list-courses`
- `admin-upsert-course`
- `admin-upsert-lesson`
- `admin-list-announcements`
- `admin-upsert-announcement`
- `admin-list-homework`
- `admin-upsert-homework`
- `admin-return-homework`
- `admin-list-videos`
- `admin-upsert-video`
- `admin-list-urgent-engine`
- `admin-upsert-urgent-engine-campaign`
- `admin-review-urgent-engine-reservation`
- `admin-list-premium-options`
- `admin-grant-premium-access`
- `admin-list-support-tickets`
- `admin-update-support-ticket`

Le relevé est limité aux appels trouvés dans le code client consulté ; il ne constitue pas l'inventaire exhaustif des fonctions déployées dans Supabase.

## 4. Constats techniques et blocages

### Authentification / Auscultation

- Le portail utilise `signUp` et `signInWithPassword` avec l'e-mail.
- Le formulaire `#diagnosticPhone` est encore de type téléphone et obligatoire.
- `loadDashboard` préremplit ce champ depuis `profiles.phone`.
- La soumission de `submit-diagnostic` transmet encore une propriété `phone`.
- Le code serveur actif de `submit-diagnostic` n'est pas versionné ici.

**État : bloqué pour correction de bout en bout.** Ne pas supprimer le champ ou changer le contrat d'API à l'aveugle ; examiner d'abord l'Edge Function TEST, le schéma réel de `diagnostic_requests` et ses dépendances.

### Quota des deux essais

- Le frontend interroge `daily-exercise-quota` avec le jeton d'accès Supabase.
- Il envoie les réponses à `daily-exercise-submit` et récupère la correction via `daily-exercise-correction`.
- Les tests historiques Netlify encore présents vérifient `phone_confirmed_at` et des OTP téléphoniques.
- La migration de moteur d'exercices présente dans `docs/migrations-local-only/` est marquée à examiner/autoriser avant application.

**État : quota côté serveur non homologué.** Le compteur affiché et la désactivation des boutons ne prouvent pas le quota serveur.

### Notifications et webhook n8n

- Le formulaire public appelle `submit-service-request` directement sur Supabase.
- Le code consulté ne démontre ni notification aux deux adresses obligatoires ni appel à `WHATSAPP_WEBHOOK_URL`.
- L'implémentation `Promise.allSettled` demandée n'est pas prouvée dans une Edge Function active accessible.

**État : non démontré.** Aucun message de succès d'interface ne doit être interprété comme preuve que les e-mails et le webhook ont été livrés.

### Administration / rôles

- Le frontend ne montre l'onglet Administration que lorsque `profiles.role === 'admin'`.
- Les actions administrateur transmettent la session Supabase au serveur.
- Le contrôle des rôles dans chaque Edge Function, les permissions SQL/RLS et les journaux d'audit ne peuvent pas être établis sans les sources et définitions actives.

**État : interface présente, contrôle backend non homologué.**

### Séparation TEST / PRODUCTION

- Le code client exige le projet TEST exact `efwkgksgpcwjcjbzwtia` ou le projet de production exact et une autorisation séparée.
- `site/candidate-config.js` présent dans la branche est déconnecté par défaut (`environment: preview`, URL et clé vides).
- Aucun accès ni changement PRODUCTION n'a été réalisé par cet audit.

## 5. Corrections non effectuées dans cet audit

Aucun code applicatif ni migration Supabase n'a été modifié pendant cet audit. Les modifications à l'aveugle du formulaire Auscultation, du compteur d'essais, des endpoints de notification ou des fonctions d'administration pourraient rendre le frontend incompatible avec le backend déployé.

## 6. Sources TEST nécessaires pour poursuivre la correction et la recette

Exporter depuis le seul projet Supabase TEST `efwkgksgpcwjcjbzwtia`, sans secrets, les sources/version déployées et les définitions SQL nécessaires pour :

1. `submit-diagnostic`
2. `daily-exercise-quota`
3. `daily-exercise-submit`
4. `daily-exercise-correction`
5. `submit-service-request`
6. Les fonctions `admin-*` réellement déployées et appelées ci-dessus
7. Les migrations actives, signatures et corps des RPC invoqués, politiques RLS et politiques Storage pertinentes

Les valeurs de secrets doivent être remplacées par des noms de variables ou des placeholders. Ne jamais inclure de clé service-role, jeton, mot de passe ou donnée personnelle.

## 7. Statut à la date de l'audit

| Élément | Statut |
|---|---|
| Cartographie des fichiers frontend | Réalisée |
| Cartographie des appels frontend | Réalisée |
| Auth e-mail de base | Présente dans le frontend |
| Auscultation email-only de bout en bout | Bloquée — Edge Function absente et champ téléphone encore présent |
| Quota serveur de deux essais | Bloqué — code Edge Function absent |
| Notifications e-mail | Non démontrées |
| Webhook n8n / `Promise.allSettled` | Non démontré |
| Sécurité des endpoints admin côté serveur | Non homologuée |
| Recette fonctionnelle candidat/admin | Non exécutée dans cet audit |
| Modifications applicatives effectuées | Aucune |
| PRODUCTION / inscriptions réelles | Non touchées ; inscriptions non ouvertes |
| PR n°13 | Ouverte, brouillon, non fusionnée |

**Règle de gouvernance : TEST validé d'abord, PRODUCTION ensuite, inscriptions seulement sur décision explicite de la Direction.**
