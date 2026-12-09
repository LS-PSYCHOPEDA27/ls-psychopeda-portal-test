FONCTIONS NON PUBLIÉES — CONSERVÉES POUR AUDIT UNIQUEMENT

Ces fonctions ont été déplacées hors du dossier Netlify functions afin qu'elles ne soient pas exposées automatiquement lors d'un déploiement de la copie :
- create-payment-intent.mjs : paiement opérateur non homologué et contrats de colonnes incompatibles.
- verify-payment.mjs : vérification fournisseur sans confirmation métier sécurisée.
- mtn-payment-callback.mjs : secret transmis en query string et flux métier non homologué.
- payment-status.mjs : dépend de colonnes absentes du schéma payments audité.
- submit-diagnostic.mjs : dépend de RPC de limitation absentes et n'a pas encore de contrat Auth/liaison dossier vérifié.

Ne pas déplacer ces fichiers dans netlify/functions avant correction et recette dédiées.
