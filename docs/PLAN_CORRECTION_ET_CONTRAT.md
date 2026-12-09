# Plan de correction et contrat d'intégration

## 1. Portail candidat
- Conserver l'interface V2 et le mode déconnecté par défaut.
- N'autoriser une configuration qu'avec un projet Supabase de recette distinct du projet principal.
- Ne pas utiliser les sept préinscriptions historiques comme données de test.
- Préserver le rattachement atomique par téléphone vérifié et dossier prévalidé.

## 2. Paiements
Le schéma cible doit permettre de distinguer :
- le propriétaire Auth (`user_id`, nullable uniquement si un flux anonyme est explicitement conçu et sécurisé) ;
- le dossier concerné (préinscription ou demande d'auscultation) ;
- le type de service et le montant dû ;
- le canal (`manual`, `wave`, `mtn_momo`, `orange_money`) ;
- la référence interne et la référence opérateur ;
- le statut de transaction opérateur ;
- le statut métier `pending`, `confirmed`, `rejected` ;
- le justificatif de paiement et l'horodatage de soumission ;
- l'identité de l'administrateur vérificateur et l'horodatage de validation.

Ne pas rendre `user_id` nullable sans définir la liaison obligatoire à un dossier et ses contrôles d'accès. Ne pas enregistrer de secrets prestataires dans des colonnes accessibles aux clients.

## 3. Règles métier à tester
- Paiement partiel de 10 000 F CFA : accès partiel uniquement selon les règles approuvées pour la formation concernée.
- Paiement intégral de 20 000 F CFA ou du montant total réellement dû : accès complet après validation administrative.
- Le seuil ne doit pas être codé comme règle universelle si le tarif varie selon la formation.
- Mode veille : aucun téléchargement protégé.
- Succès prestataire : attente de validation administrative ; aucun déblocage automatique.
- Rejet administratif : aucun callback ultérieur ne réouvre le paiement.
- Les preuves et documents Premium restent privés.

## 4. Séquence de recette obligatoire
1. Créer une base de recette distincte et vérifier son projetRef.
2. Établir la migration SQL à partir du schéma réel complet et des triggers/RLS existants.
3. Exécuter la migration uniquement sur la recette.
4. Tester les fonctions Netlify avec des identifiants de test et des paiements simulés.
5. Tester RLS, Storage, mode veille, accès partiel/complet et validation admin.
6. Produire un rapport de recette et un plan de retour arrière.
7. Demander une autorisation séparée avant toute application en production.

## 5. Interdictions dans ce paquet
Aucune connexion au projet principal, aucun secret réel, aucune migration exécutée, aucun déploiement Netlify, aucune modification des dossiers existants.
