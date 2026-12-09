# État de l'implémentation Espace candidat — 26 novembre 2026

## Déjà réalisé dans cette préparation locale

- Relecture du cahier des charges consolidé (7 pages).
- Vérification en lecture seule du schéma, migrations, RLS, déclencheurs et fonctions Auth.
- Vérification agrégée des 7 dossiers sans affichage des numéros : tous les téléphones suivent le format +225 + 10 chiffres ; les sept dossiers sont prévalidés ; aucun n'est encore associé à un compte Auth.
- Création de la page mobile `site/espace-candidat.html`.
- Raccordement client à l'URL Supabase du projet avec la clé publishable déjà utilisée par la vitrine, sans clé secrète.
- Création de compte téléphone + mot de passe avec étape OTP SMS dans le front-end.
- Connexion, déconnexion et lecture du profil, du dossier personnel, de l'historique des paiements et des annonces.
- Préparation SQL de la garde d'éligibilité, du rattachement après confirmation du téléphone et de l'identifiant LSP27.
- Préparation distincte de la correction des politiques d'accès aux cours.
- Tests locaux du format téléphone, des libellés et de la syntaxe JavaScript : 3 tests réussis.

## Non réalisé / non validé

- Migration SQL non exécutée.
- Fonctionnalités Supabase non déployées.
- Paramétrage du fournisseur SMS/OTP et durée d'expiration 10 minutes non vérifiés.
- Aucun compte Auth créé ; aucun des sept candidats n'a été utilisé comme cobaye.
- Aucun test Auth/SMS/RLS de bout en bout sur une base Supabase isolée.
- Aucune mise à jour de Netlify et aucun déploiement du site.
- Pas de tests réels d'accès aux cours, car le montant total dû et le dossier d'inscription pédagogique ne sont pas encore reliés.

## État par étape

| Étape | État |
|---|---|
| Cahier des charges repris | Fait |
| Préparation du front-end local | Fait |
| Préparation SQL côté candidat | Préparée, non exécutée |
| Raccordement Supabase production | Partiel : endpoint et clé publique côté navigateur ; fonctions/RLS non activées |
| Tests locaux | Réussis : 3 tests unitaires et contrôles syntaxiques |
| Tests réels Auth/SMS/RLS | Bloqués : aucun environnement Supabase de recette disponible |
| Déploiement Netlify | Non effectué |
| Ouverture des comptes candidats | Interdite tant que les tests et validations ne sont pas terminés |
