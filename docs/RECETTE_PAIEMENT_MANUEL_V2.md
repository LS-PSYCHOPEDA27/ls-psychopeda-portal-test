# Recette fonctionnelle — paiement manuel V2

**Portée :** paquet local de recette uniquement. Aucun déploiement Netlify et aucune modification du projet Supabase principal.

## Parcours candidat ajouté
1. Le candidat connecté choisit le service, le moyen de paiement, saisit la référence et joint un reçu PDF/PNG/JPEG (5 Mo maximum).
2. Pour la scolarité, il peut déclarer une avance de 10 000 F CFA ou le règlement complet de 20 000 F CFA. Les autres services ont un montant fixé côté serveur.
3. Le justificatif est envoyé dans le bucket privé `payment-proofs`, dans le dossier UUID du candidat.
4. La fonction `submit-manual-payment` valide le JWT, le rôle candidat, le dossier de stockage, le service, le moyen de paiement et le montant côté serveur, puis crée un paiement `pending`.
5. Aucun accès n'est accordé au dépôt du justificatif. Seule la décision administrative `confirmed` déclenche le recalcul des droits via la fonction SQL déjà installée dans l'environnement de test.

## Parcours administration ajouté
- La rubrique Administration n'est affichée que pour un profil `admin`.
- `admin-list-payments` vérifie la session et le rôle admin avant de retourner les paiements en attente.
- Le justificatif est consulté par URL signée de courte durée.
- La confirmation/le rejet passe par `admin-verify-payment`, qui vérifie à nouveau l'identité et le rôle côté serveur.

## Documents et mode veille
- La page interroge `documents` sous RLS et demande une URL signée au bucket privé `premium-documents`.
- Le mode `veille` bloque l'affichage des documents et l'accès au lien de téléchargement.
- Les seuils 10 000 / 20 000 F CFA reposent sur les paiements de type `tuition` confirmés, selon les fonctions SQL de l'environnement de recette.

## Migration de stockage à appliquer en recette
Fichier : `supabase/migrations/20261207170000_manual_payment_proof_upload.sql`.
Elle autorise seulement l'insertion d'un justificatif dans le dossier Storage portant l'UUID de l'utilisateur connecté. Elle ne donne aucun droit de lecture à un candidat sur les justificatifs.

Cette migration **n'a pas été appliquée** par cette correction locale. Il faut l'appliquer au projet `LS-PSYCHOPEDA-TEST` puis vérifier la policy Storage et réaliser un vrai dépôt avec un compte candidat de test.

## Variables Netlify de recette
Conserver les variables serveur décrites dans `.env.example` : `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (ou l'ancien `SUPABASE_SERVICE_ROLE_KEY`), `ALLOWED_ORIGINS`, `PUBLIC_SITE_URL`, `PAYMENT_MODE=mock`, `PAYMENT_ACCESS_TOKEN_SECRET`, `RATE_LIMIT_PEPPER`.
Ne jamais placer la clé secrète dans `candidate-config.js` ou dans le navigateur.

## État de vérification
- Syntaxe JavaScript/Netlify : vérifiée.
- Tests automatisés : 10/10 réussis.
- Parcours navigateur réel avec session candidate : non exécuté.
- Dépôt réel dans Storage : non exécuté.
- Vérification réelle par compte admin : non exécutée.
- Déploiement : non effectué.

Le statut de livraison est donc **corrigé localement — prêt pour recette intégrée**, et non « validé en production ».
