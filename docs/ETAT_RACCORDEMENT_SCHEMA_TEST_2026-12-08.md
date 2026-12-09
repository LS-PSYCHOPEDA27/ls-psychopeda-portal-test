# Copie de travail — raccordement schéma LS-PSYCHOPEDA-TEST

Statut : adaptation locale partielle, non déployée. Projet cible : `LS-PSYCHOPEDA-TEST` (`efwkgksgpcwjcjbzwtia`).

## Corrections appliquées dans cette copie
- `candidate-portal.js` ne sélectionne plus `profiles.candidate_code` (colonne absente).
- Retrait des requêtes vers `candidate_pre_registrations` et `announcements` (tables absentes). Le portail affiche explicitement que le dossier doit être rapproché par la Direction et que les annonces ne sont pas raccordées.
- La création de compte est suspendue dans cette copie : le schéma test ne permet pas de vérifier l’éligibilité d’un candidat prévalidé. La connexion d’un compte test déjà provisionné reste disponible.
- Le cumul affiché de scolarité est une information indicative calculée depuis les paiements `tuition` confirmés du compte connecté ; il ne déverrouille aucun droit. Les droits doivent être calculés et appliqués côté serveur/RLS.
- `submit-manual-payment.mjs` accepte les valeurs `manual`, `wave`, `mtn_momo`, `orange_money`, `other`, conformes à la contrainte observée de `payments.method`. Le formulaire envoie `manual` au lieu de `cash`.
- `candidate-domain.js` reconnaît les types de paiement utilisés dans le schéma test.
- Les migrations V2 dépendant d’un schéma d’une autre génération sont déplacées dans `docs/reference-only-migrations/` afin qu’elles ne soient pas prises pour des migrations prêtes à exécuter.

## Fonctions conservées dans la copie
- `submit-manual-payment.mjs` : dépôt d’une preuve et création `pending` dans `public.payments`, sous réserve de recette RLS/Storage.
- `payment-status.mjs` : consultation avec jeton d’accès, à tester.
- `admin-list-payments.mjs` : liste des paiements en attente, à tester.
- `admin-verify-payment.mjs` : conservée sans modification ; dépend de la fonction SQL et de ses privilèges exacts. Ne pas considérer validée avant revue du corps SQL et tests administrateur.
- `submit-diagnostic.mjs` : conservée en référence, à vérifier avec le contrat exact de `diagnostic_requests`.
- `payment-core.mjs` et `payment-guards.mjs` : conservés, audit sécurité requis.

## Fonctions non homologuées pour activation
- `create-payment-intent.mjs`, `verify-payment.mjs`, `mtn-payment-callback.mjs` : ne pas activer dans un déploiement de recette avant vérification des intégrations opérateurs, des états et des politiques. Aucune preuve d’intégration marchande réelle n’est établie.
- `announcements.js`, `session.js`, `attempt.js` de V3.2.6 ne sont pas fusionnés : leur schéma et leur quota ne correspondent pas au contrat des tables privées existantes.

## Bloquants non résolus (ne pas masquer)
1. Le schéma test n’a pas de table de préinscription/inscription ; le parcours d’éligibilité et de rattachement d’un dossier n’est donc pas fonctionnel. Aucun compte candidat neuf ne doit être créé depuis cette interface.
2. `admin_verify_payment` doit être relue (signature, corps, droits) et testée avant validation de paiement.
3. Les politiques RLS et Storage doivent être contrôlées pour le dépôt et la lecture des preuves, les documents, les téléchargements et le mode `veille`.
4. Aucun calcul central serveur des seuils 10 000/20 000 F CFA n’est validé ici. Le total affiché n’est qu’informatif.
5. Le mode `veille` est affiché comme blocage UI mais le refus de téléchargement doit aussi être imposé côté serveur/Storage.
6. Les annonces restent indisponibles jusqu’à décision sur une source réellement existante.
7. Le compteur global des deux tentatives doit être raccordé aux fonctions privées existantes avec identité téléphone vérifiée et opération atomique.

## Interdictions conservées
- Ne pas créer `payment_transactions` ni autre registre financier parallèle.
- Ne pas créer ni modifier de tables dans Supabase avec cette copie.
- Ne pas importer, fusionner ou modifier les dossiers historiques.
- Ne pas connecter cette copie à la production.
- Ne pas déployer sur Netlify.

## Validation
Cette copie doit passer les tests statiques et unitaires locaux avant tout raccordement au projet test. Les tests locaux ne valent pas preuve d’intégration Supabase réelle.

## Contrôles SQL en lecture seule complémentaires (8 décembre 2026)

- `public.admin_verify_payment(uuid,text,text,uuid)` existe et sa signature correspond à l'appel RPC de `admin-verify-payment.mjs`. Son corps exige que `p_admin_id` corresponde à un profil `admin`, applique une décision idempotente sur `pending`, renseigne `verified_by`, `verified_at`, `confirmed_at` et écrit dans `admin_audit_log`. La fonction est `SECURITY DEFINER`; son exécution doit rester réservée au service role, et la fonction Netlify doit continuer à vérifier le JWT et le rôle administrateur avant l'appel. Ne pas appeler directement depuis le navigateur.
- `private.admin_verify_payment(uuid,text,text)` est une autre fonction, distincte, qui vérifie `auth.uid()` et le rôle admin. Elle n'est pas l'endpoint invoqué par le code V2.
- RLS `payments_select_owner_or_admin` limite la lecture au propriétaire ou à l'administrateur.
- RLS `profiles_select_self_or_admin` limite la lecture du profil au propriétaire ou à l'administrateur.
- RLS `documents_select_by_access` et la policy Storage `lsps_premium_documents_access` utilisent `private.candidate_is_active()` et `private.candidate_access_level()`.
- `private.candidate_access_level()` calcule les seuils depuis les paiements confirmés de type `tuition`/`scolarite` et `profiles.access_mode='active'`. En revanche, elle ne vérifie pas une inscription approuvée, car aucune table `inscriptions` n'existe dans le schéma test. Il reste donc dangereux d'ouvrir les cours et documents aux comptes candidats avant d'avoir une condition serveur d'inscription validée.
- La policy Storage `lsps_candidate_payment_proof_insert` limite le dépôt au dossier UUID du compte et aux extensions PDF/PNG/JPG/JPEG ; la lecture des preuves est réservée à `private.is_admin()`.

## Mesure de prudence dans la copie

L'affichage et l'ouverture des documents ne doivent pas être considérés homologués. La copie doit conserver le portail de compte/paiements en mode recette contrôlée, mais ne doit pas être publiée ou utilisée avec des candidats réels tant que le contrôle d'inscription approuvée n'est pas imposé côté base/serveur. La simple désactivation du lien dans l'interface ne remplace pas une policy RLS.
