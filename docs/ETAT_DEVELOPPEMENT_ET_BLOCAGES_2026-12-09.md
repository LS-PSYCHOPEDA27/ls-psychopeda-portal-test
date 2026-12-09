> **Mise à jour :** ce document est un instantané historique antérieur au lot de compléments du 9 décembre. Pour l’état courant, les migrations (30 au total), les 49 fonctions et les 108 tests, consulter `docs/ETAT_EXECUTION_PLAN_MAITRE_2026-12-09.md` et `docs/DEPLOIEMENT_MIGRATIONS_TEST_2026-12-09.md`.

# État de développement LS-PSYCHOPEDA — 9 décembre 2026

## Synthèse

La copie locale isolée a été enrichie au-delà de la simple vitrine : les parcours candidats, le paiement manuel, les tableaux de bord, les services, les cours/leçons, la bibliothèque de documents et le moteur des exercices sont désormais préparés dans le code.

**Note de version : ce document décrit l’état de développement avant l’application des huit migrations TEST. Il est historique et supersédé pour l’état courant par `ETAT_PREPARATION_DEPLOIEMENT_2026-12-09.md` et `ETAT_FINALISATION_SERVICES_2026-12-09.md`.**

## Développements locaux réalisés

### 1. Vitrine et demandes publiques
- Formulaire public de demande d'inscription et de services.
- Création d'une demande avant l'activation du compte candidat.
- La demande d'Auscultation est renvoyée vers l'espace candidat authentifié ; le formulaire public ne propose plus un paiement d'Auscultation non rapprochable.
- Informations sur les services et disponibilité des places Moteur d'urgence (15 places offertes sous réserve de disponibilité).
- Annonces publiques et espace d'exercices quotidiens.

### 2. Inscription et comptes
- Activation candidat après OTP et demande préalable correspondante.
- Parcours de conversion d'un visiteur d'exercices déjà authentifié vers un compte candidat, avec vérification SMS avant activation.
- L'inscription reste en attente d'approbation administrative ; aucun compte n'est automatiquement approuvé.

### 3. Paiement manuel et scolarité
- Déclaration de paiement rattachée à une demande de service ou à une inscription précise.
- Frais d'inscription comparés au montant fixé pour le dossier.
- Scolarité due fixée par la Direction pour chaque inscription.
- Paiement initial autorisé à hauteur de la moitié du dû ou en paiement complet ; après paiement partiel, seul le solde est accepté.
- Anti-doublon atomique préparé par index SQL unique sur les demandes et les références.
- Validation/rejet admin ; motif de rejet obligatoire côté serveur.
- Les fonctions Wave/MTN/Orange automatiques restent désactivées. Les méthodes opérateur saisies dans le formulaire manuel ne valent pas confirmation automatique.

### 4. Droits pédagogiques par formation
- Les paiements de scolarité portent un `inscription_id`.
- La Direction fixe `tuition_due` et `registration_fee` sur chaque inscription approuvée.
- La fonction d'accès calcule le niveau par formation : moins de la moitié = aucun accès payant ; moitié ou plus = partiel ; totalité = complet, sous réserve des frais d'inscription confirmés et du mode candidat actif.
- Les cours, leçons et documents sont rattachés à une formation/cours ; les documents non rattachés ne peuvent pas bénéficier par erreur d'un accès partiel/complet.
- Le mode veille est contrôlé dans les règles d'accès serveur/RLS préparées.

### 5. Tableau de bord administrateur
- File de demandes de service.
- Liste des paiements, justificatifs et décisions.
- Approbation/rejet des inscriptions avec fixation des frais.
- Gestion et édition des cours et leçons.
- Téléversement des documents dans le bucket privé et rattachement aux cours.
- Gestion des annonces.
- Gestion des QCM, correction et publication/dépublication.
- Attribution d'accès Premium après paiement confirmé.

### 6. Exercices quotidiens
- Compte visiteur créé côté serveur et vérification SMS.
- Identité par HMAC du téléphone vérifié, pas par cookie.
- Deux essais gratuits au total, toutes matières confondues, avec quota atomique serveur.
- Correction différée côté serveur ; réponse et explication absentes de l'API publique.
- Trois premiers QCM Logique, SGFP et Psychopédagogie sont préchargés comme brouillons. Ils doivent être relus avant publication.

### 7. Configuration de publication
- `netlify.toml` publie `site/` et ne rend accessibles que les fonctions présentes dans `netlify/functions/`.
- `npm run build` exécute contrôles et tests puis génère `candidate-config.js`.
- Le générateur bloque un build TEST sur un hostname de production et exige deux confirmations explicites pour la configuration navigateur PRODUCTION.
- Aucun secret serveur n'est écrit dans la configuration navigateur.

## État des contrôles

| Contrôle | Résultat |
|---|---|
| Tests unitaires et contrats | 83/83 réussis |
| Syntaxe JavaScript | Réussie |
| HTML : identifiants dupliqués | Aucun sur les deux pages principales |
| Ressources locales référencées | Toutes présentes |
| Sélecteurs littéraux candidat | Tous présents dans `espace-candidat.html` |
| Tests Auth/Storage/SQL | Simulés ou statiques uniquement |
| Connexion réelle Supabase | Non effectuée |
| Déploiement Netlify | Non effectué |

## Fonctions Netlify

28 fonctions actives sont présentes dans `netlify/functions/`. Elles couvrent les demandes, l'activation, le paiement manuel, l'administration, les annonces, les cours/leçons et les exercices.

Les endpoints `create-payment-intent`, `verify-payment`, `mtn-payment-callback` et les anciens endpoints incompatibles restent dans des répertoires désactivés, hors de la configuration publiée.

## Vérifications de schéma TEST effectuées en lecture seule

- Les tables privées de quota quotidien et la RPC atomique `private.consume_daily_exercise_attempt` existent ; les contrats locaux s’alignent sur leurs paramètres/résultats observés.
- La table `diagnostic_requests` possède les colonnes nécessaires au rattachement candidat/paiement et au suivi de rejet.
- Les tables `courses`, `inscriptions`, `payments`, `documents`, `candidate_service_requests` et `admin_audit_log` ont été relues pour adapter les colonnes et signatures des migrations.
- Le rôle `supabase_auth_admin` existe pour le grant de l’Auth Hook.
- Ces vérifications n’ont exécuté aucune écriture ni migration.

## Blocages externes et validations nécessaires

1. Appliquer et vérifier les huit migrations dans Supabase TEST après autorisation explicite.
2. Vérifier l'Auth Hook et la création du rôle `exercise_visitor` côté serveur.
3. Configurer le fournisseur SMS, le délai OTP de 10 minutes et CAPTCHA/limites anti-abus.
4. Créer un compte admin de test et un compte candidat de test ; vérifier connexion, activation, récupération et rôles.
5. Tester Storage `payment-proofs` et `premium-documents`, les signatures d'URL et les accès en mode veille.
6. Tester les RPC de paiement, les rejets, les doublons et les seuils par inscription.
7. Affecter une formation à chaque cours existant et rattacher les documents concernés.
8. Publier les premiers QCM seulement après validation pédagogique.
9. Vérifier l'affichage et le parcours complet sur téléphone réel.
10. Connecter Netlify et examiner les variables de build/serveur avec l'utilisateur ; publier seulement après validation.
11. Tester la vitrine réelle en production uniquement avec le projet Supabase PRODUCTION exact. Les candidats réels ne doivent jamais être dirigés vers TEST.
12. Homologuer séparément les paiements automatiques ; ils ne font pas partie de la version active.

## Verrous respectés

- Aucune écriture dans Supabase TEST ou PRODUCTION.
- Aucune modification Netlify ni publication.
- Aucune donnée réelle touchée.
- Copie source et archive initiale conservées.
- La copie corrigée est une préparation de recette, pas une homologation production.
