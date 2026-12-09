# LS-PSYCHOPEDA — Paquet de développement local isolé

**Statut : développement local avancé, 83 tests réussis, NON DÉPLOYÉ, NON RACCORDÉ.**

La copie contient les corrections d'interface et les nouveaux modules préparés : inscription et activation candidat, paiements manuels liés aux demandes et inscriptions, gestion administrative, annonces, cours/leçons, bibliothèque documentaire, droits par formation, Premium et moteur des exercices quotidiens.

Les huit migrations SQL sont regroupées dans `docs/migrations-local-only/`. Elles n'ont pas été exécutées. Les appliquer uniquement après autorisation, d'abord dans Supabase TEST, puis valider chaque scénario avant d'envisager une migration production distincte.

Les fonctions de paiement automatique restent dans les répertoires désactivés. Aucun callback opérateur n'est homologué.

Consulter :
- `docs/ETAT_DEVELOPPEMENT_ET_BLOCAGES_2026-12-09.md`
- `docs/MIGRATIONS_ORDER_AND_RUNBOOK.md`
- `README_RECETTE.md`
