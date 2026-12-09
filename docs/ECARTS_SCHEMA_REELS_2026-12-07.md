# Écarts entre les fonctions paiement archivées et le schéma Supabase réel

État établi à partir des contrôles en lecture seule disponibles au 07/12/2026. À revalider avant toute migration.

## Table `payments`
Colonnes confirmées : `id`, `user_id`, `amount`, `method`, `reference`, `status`, `verified_by`, `verified_at`, `created_at`, `payment_type`, `proof_path`, `submitted_at`.

`user_id` est NOT NULL. Les fonctions de paiement archivées insèrent `user_id: null` : insertion impossible dans le schéma actuel.

Colonnes attendues par les anciennes fonctions mais absentes : `service_code`, `service_label`, `candidate_name`, `candidate_phone`, `currency`, `provider_reference`, `provider_status`, `provider_payload`, `checkout_url`, `confirmed_at`, `diagnostic_request_id`, `access_token_hash`.

## Dépendances SQL absentes
Les RPC `consume_payment_rate_limit`, `claim_payment_idempotency`, `attach_payment_idempotency`, `release_payment_idempotency` et les tables `payment_idempotency`, `payment_rate_limits`, `payment_callback_events` ne sont pas installées.

## Table `diagnostic_requests`
Les colonnes nécessaires à l'enregistrement d'une demande d'auscultation sont présentes. En revanche, `submit-diagnostic.mjs` appelle `consume_payment_rate_limit`, absent : le parcours peut échouer avant l'insertion.

## Décision technique
Ne pas adapter les fonctions par simple renommage de colonnes. Il faut d'abord définir un modèle de paiement unique :
- paiements manuels et paiements prestataires reliés à un dossier/candidat identifiable ;
- justificatif et référence conservés ;
- statut prestataire distinct du statut métier ;
- succès opérateur = `SUCCESSFUL_AWAITING_ADMIN`, sans déblocage automatique ;
- seule validation administrative autorisée déclenche l'accès ;
- aucune mise à jour financière ne contourne les triggers de protection existants.
