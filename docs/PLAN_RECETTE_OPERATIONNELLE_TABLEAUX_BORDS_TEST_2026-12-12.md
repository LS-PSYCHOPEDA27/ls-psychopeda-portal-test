# Plan de recette opérationnel — tableaux de bord candidat et administrateur (TEST)

**Date :** 12 décembre 2026  
**Dépôt :** `LS-PSYCHOPEDA27/ls-psychopeda-portal-test`  
**Branche :** `fix/email-only-service-requests`  
**Périmètre :** environnement TEST exclusivement.

## 1. Règles de conduite et de preuve

- Aucune requête, migration, modification de configuration ou écriture dans Supabase PRODUCTION.
- Aucune ouverture d'inscription réelle.
- La PR n°13 reste ouverte, en brouillon et non fusionnée.
- Utiliser exclusivement des comptes, paiements, dossiers et contenus fictifs de TEST.
- Ne jamais présenter un écran ou un bouton présent dans le frontend comme une fonction validée sans preuve de bout en bout.
- Pour chaque cas, consigner : identifiant, préconditions, action, résultat attendu, résultat observé, preuve, statut et anomalie.
- Statuts autorisés : **À tester**, **Bloqué — dépendance manquante**, **Échec**, **Réussi avec preuve**, **Validé**.
- Une correction n'est « exécutée » qu'après commit TEST ; elle n'est « validée » qu'après un nouveau test réussi.

## 2. Ordre de recette (huit étapes)

### Étape 1 — Connexion et profil candidat
**Contrôles**
- Inscription/connexion par e-mail et mot de passe, confirmation e-mail et récupération du mot de passe.
- Aucun OTP SMS ni téléphone obligatoire dans le parcours d'identification.
- Chargement du profil, rôle candidat, code candidat, statut et parcours.
- Gestion des sessions expirées, erreurs réseau et profil absent.

**Réussite si :** le candidat TEST se connecte par e-mail, voit uniquement ses propres données et peut récupérer son accès sans SMS. Les contrôles d'autorisation doivent aussi être confirmés côté serveur.

### Étape 2 — Rubriques du tableau de bord candidat
**Contrôles**
- Accueil, profil, inscriptions/dossiers, paiements, cours/leçons, annonces et assistance.
- Devoirs et remises, vidéothèque, documents, coffre-fort Premium et exercices.
- États vides, chargement, erreurs, navigation et actualisation.
- Cloisonnement des données entre deux comptes candidats TEST.

**Réussite si :** chaque rubrique affiche les données attendues du seul candidat connecté, ou un état vide explicite ; aucune donnée d'un autre compte n'est accessible.

### Étape 3 — Accès administrateur et contrôle des rôles
**Contrôles**
- L'onglet Administration est visible uniquement pour un compte TEST dont le rôle est administrateur.
- Un candidat ne peut pas appeler directement les fonctions d'administration.
- Vérification serveur des rôles pour chaque action sensible, pas seulement masquage frontend.
- Tableau de pilotage et indicateurs.

**Réussite si :** un administrateur TEST autorisé accède aux fonctions prévues et un candidat reçoit un refus côté serveur sur chaque action administrative.

### Étape 4 — Inscription et paiement fictifs
**Contrôles**
- Création/consultation d'un dossier fictif.
- Soumission d'une preuve de paiement fictive, statut en attente, validation/rejet par administrateur TEST.
- Cohérence des montants, références, historique et statut.
- Aucun transfert d'argent ni paiement réel.

**Réussite si :** la preuve est rattachée au bon dossier, la validation est auditée et le statut candidat reflète la décision administrative.

### Étape 5 — Déblocage des cours selon les seuils
**Contrôles**
- Accès partiel à partir de 10 000 F CFA et accès complet à partir de 20 000 F CFA, après validation administrative.
- Vérifier les droits avant paiement, après paiement partiel, après paiement complet et en mode veille.
- Vérifier les téléchargements et contenus Premium protégés côté serveur.

**Réussite si :** les droits correspondent aux seuils configurés et aucun accès protégé n'est obtenu en contournant l'interface.

### Étape 6 — Publication et gestion des contenus
**Contrôles**
- Création, brouillon, publication, modification et dépublication d'un cours/une leçon.
- Création et publication d'un exercice quotidien, d'un devoir et d'une annonce.
- Remise d'un devoir par candidat puis retour/correction par administrateur.
- Vérifier le quota de deux essais gratuits côté serveur, par utilisateur et selon la règle officielle.

**Réussite si :** les contenus publiés deviennent visibles selon les droits, les brouillons restent privés et le quota ne peut pas être contourné côté client.

### Étape 7 — Premium, mode veille et assistance
**Contrôles**
- Attribution d'un droit Premium après validation d'un paiement fictif.
- Refus d'accès Premium avant validation et révocation/suspension selon les règles.
- Mode veille : blocage des ressources et téléchargements soumis au paiement incomplet.
- Création, consultation et mise à jour d'un ticket d'assistance.

**Réussite si :** chaque droit suit l'état administratif du dossier et les refus sont appliqués par le backend.

### Étape 8 — Affichage ordinateur et téléphone
**Contrôles**
- Parcours candidat et administrateur sur grand écran et viewport mobile.
- Menus, tableaux, formulaires, boutons, modales, messages d'erreur et zones défilantes.
- Contraste, libellés, focus clavier et absence de débordement horizontal.
- Vérifier la vitrine TEST et les deux tableaux de bord sans utiliser de données réelles.

**Réussite si :** les parcours essentiels restent utilisables sur ordinateur et téléphone, sans élément bloquant ni fuite de données.

## 3. Matrice initiale de suivi

| Domaine | État initial | Dépendance / preuve requise |
|---|---|---|
| Auth e-mail de base | Partiellement présent dans le frontend | Compte candidat TEST et vérification de bout en bout |
| Auscultation / diagnostic | Bloqué | Champ téléphone encore présent ; source Edge Function active `submit-diagnostic` manquante |
| Rubriques candidat | Présentes dans le code, non homologuées | Essais fonctionnels avec deux comptes fictifs |
| Administration | Présente dans le code, non homologuée | Compte admin TEST et vérification des autorisations serveur |
| Paiements / inscriptions | Non homologués | Dossiers et preuves fictifs ; fonctions backend actives |
| Seuils / mode veille | Non homologués | Vérification des gardes d'accès côté serveur |
| Exercices / quota | Bloqué pour validation backend | Sources Edge Functions actives et test du quota serveur |
| Cours / devoirs / annonces / Premium / assistance | Non homologués | Essais fonctionnels et vérification des droits serveur |
| Responsive ordinateur/mobile | CSS présent, rendu réel non vérifié | Captures ou rapport de test sur les deux formats |
| Notifications e-mail / webhook | Non démontrées | Preuve d'envoi aux deux adresses obligatoires et appel webhook n8n si configuré |

## 4. Blocage technique à lever avant les essais de bout en bout

Le dépôt ne contient pas les sources des Edge Functions Supabase actives. Les handlers Netlify historiques ne sont pas considérés comme le backend courant et ne doivent pas être modifiés en substitution.

Sources TEST nécessaires :
1. `submit-diagnostic`
2. `daily-exercise-quota`
3. `daily-exercise-submit`
4. `daily-exercise-correction`
5. `submit-service-request`
6. Fonctions d'administration réellement appelées par le tableau de bord (liste des paiements, validation, dossiers, cours, devoirs, annonces, Premium et assistance).

**Action attendue pour débloquer :** fournir un export ZIP des fonctions déployées sur le projet Supabase TEST `efwkgksgpcwjcjbzwtia`, ou leurs sources complètes avec leurs noms et versions. Ne pas inclure de secrets, clés privées, jetons ou données personnelles. Les variables d'environnement peuvent être remplacées par des noms/valeurs fictifs.

Aucune intervention sur Supabase n'est effectuée par ce plan. Toute opération de base de données ou de déploiement de fonction sera précédée d'une vérification explicite du projet TEST ciblé.

## 5. Livrables de la recette

- Un journal de tests daté, avec preuves et statuts.
- Une liste d'anomalies classées bloquantes, majeures ou mineures.
- Les corrections frontend/backend réalisées uniquement sur la branche TEST.
- Un rapport de synthèse distinguant préparé, exécuté et validé.
- Un avis de validation des tableaux de bord ; cet avis ne vaut ni autorisation de fusion de la PR n°13, ni autorisation de production, ni ouverture des inscriptions.

## 6. Première séquence de travail

1. Confirmer l'état de la branche et du commit de départ.
2. Cartographier les appels frontend des deux tableaux de bord vers les fonctions backend.
3. Identifier les écarts email-only et les contrôles de rôle/droits à vérifier.
4. Corriger d'abord les problèmes frontend démontrables sans toucher aux données.
5. Exécuter les tests statiques disponibles et consigner les résultats.
6. Attendre les sources des fonctions actives pour toute validation de bout en bout dépendant du backend.

**État à l'ouverture :** plan enregistré ; recette fonctionnelle non encore exécutée ; tableaux de bord non homologués.
