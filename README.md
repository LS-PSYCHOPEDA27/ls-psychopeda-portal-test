# LS-PSYCHOPEDA 2027 — Nouvelle vitrine et portail candidat

## État au 9 décembre 2026

**Registre maître avant déploiement :** `docs/MASTER_PLAN_COMPLETUDE_AVANT_DEPLOIEMENT_2026-12-09.md` consolide les éléments oubliés, les décisions à obtenir et l'ordre de finalisation. Les éléments marqués à développer/configurer/homologuer ne sont pas déclarés opérationnels.

**Copie locale isolée enrichie et testée — NON DÉPLOYÉE — base Supabase TEST migrée, configuration navigateur volontairement déconnectée par défaut.**

Cette livraison reprend la copie corrigée du 8 décembre et ajoute les parcours, fonctions, écrans d'administration et migrations décrits dans `docs/ETAT_DEVELOPPEMENT_ET_BLOCAGES_2026-12-09.md`. Les 21 migrations SQL locales de ce dossier ont été appliquées et vérifiées sur le seul projet Supabase TEST (33 migrations au total dans son historique) `efwkgksgpcwjcjbzwtia`. La base PRODUCTION `gsjuduwnqnrpaxrekiwc` a reçu uniquement des corrections de sécurité ciblées explicitement autorisées (droits structurels, mode veille des documents et téléchargements Premium, ACL par défaut du rôle propriétaire `postgres`). Aucune donnée candidat/paiement n’a été modifiée. Aucun site Netlify ni paramètre de site n’a été modifié. La connexion au compte Netlify a été confirmée le 9 décembre à 12:26 UTC.

## Composants préparés et services

Le rapport d’exécution détaillé est dans `docs/ETAT_EXECUTION_PLAN_MAITRE_2026-12-09.md`. L’audit de la copie locale et ses corrections sont consignés dans `docs/AUDIT_LOCAL_VITRINE_2026-12-09.md`. L’écart de schéma PRODUCTION/TEST est documenté dans `docs/PRODUCTION_SCHEMA_DRIFT_AND_RECONCILIATION_2026-12-09.md`. La matrice des parcours et les conditions d’activation restent dans `docs/ETAT_FINALISATION_SERVICES_2026-12-09.md`. Les services sont intégrés dans la copie locale, mais leur recette navigateur réelle reste à terminer.



- `site/` : vitrine publique, formulaire de demandes, annonces, exercices quotidiens, espace candidat, paiements, cours, leçons, vidéos (catalogue non publié), devoirs, assistance, réexamen de paiements, documents et interface d'administration.
- `netlify/functions/` : 49 fonctions actives destinées aux demandes, comptes candidats, paiements manuels, gestion administrative, annonces, contenus pédagogiques et exercices.
- `netlify/shared/` : contrôles d'authentification, contrats et fonctions communes non exposées comme endpoints.
- `netlify/functions-disabled-until-contract-validation/` et `netlify/functions-disabled-until-schema-migration/` : fonctions automatiques et endpoints non homologués maintenus hors du répertoire publié.
- `docs/migrations-local-only/` : 21 migrations SQL appliquées sur Supabase TEST le 9 décembre 2026 ; conserver ces fichiers comme référence de déploiement. `docs/remediation-applied/` contient les traces SQL des corrections directes déjà appliquées sur TEST/PRODUCTION : ne pas les rejouer aveuglément.
- `tests/` : tests unitaires, tests de contrat, tests de sécurité statique et vérifications de l'interface.
- `scripts/` : génération sécurisée de la configuration navigateur selon l'environnement de build.

## Vérifications locales

Depuis la racine :

```bash
npm run check
npm test
npm run build
```

Dernier résultat : **115 tests réussis, 0 échec**, contrôles syntaxiques JavaScript réussis, scripts HTML et ressources locales contrôlés, identifiants HTML sans doublon et sélecteurs littéraux de l'espace candidat présents.

Les tests réseau utilisent des réponses simulées. Ils ne prouvent pas le fonctionnement réel d'Auth/SMS, RLS, Storage, des RPC, des tableaux de bord connectés ou d'un paiement.

## Séparation TEST / PRODUCTION

La configuration de navigateur est générée au build par `scripts/generate-candidate-config.mjs`. La liste des variables et l’ordre de raccordement du futur site TEST sont détaillés dans `docs/NETLIFY_TEST_CONFIGURATION_CHECKLIST.md`.

- `preview` : déconnecté par défaut.
- `test` : ref Supabase TEST exact `efwkgksgpcwjcjbzwtia` et hostname contenant `test`, `deploy-preview` ou `localhost`.
- `production` : ref PRODUCTION exact `gsjuduwnqnrpaxrekiwc`, `ALLOW_PRODUCTION_PUBLIC_CLIENT=true` et `CONFIRM_PRODUCTION_PUBLIC_CLIENT=I_CONFIRM_REAL_CANDIDATES_USE_PRODUCTION`.

La clé navigateur est uniquement une clé publishable/anon. `SUPABASE_SECRET_KEY` ou `SUPABASE_SERVICE_ROLE_KEY` reste exclusivement dans les variables serveur Netlify. Un site de recette doit être distinct du domaine public de production.

## Paiements

Le circuit manuel est préparé : demande, justificatif, vérification administrative, inscription liée, scolarité rattachée à une inscription, et contrôle de montant selon la scolarité fixée par la Direction. Les niveaux d'accès sont calculés par formation : inscription approuvée, frais d'inscription confirmés, puis paiement partiel ou complet de la scolarité.

Les paiements automatiques Wave, MTN MoMo et Orange Money ne sont pas homologués et restent désactivés. Les méthodes opérateur proposées dans le circuit manuel signifient « paiement déclaré avec justificatif », pas une confirmation automatique de l'opérateur.

## Exercices quotidiens

Le moteur prévoit une vérification SMS, deux essais gratuits au total par numéro vérifié, toutes matières confondues, un compteur serveur HMAC et une correction différée. Trois premiers QCM sont insérés comme brouillons dans la migration ; ils ne seront pas visibles des candidats tant qu'un administrateur ne les aura pas relus et publiés.

La valeur `DAILY_EXERCISE_CORRECTION_DELAY_MINUTES=180` est provisoire et doit être confirmée par la Direction pédagogique. Le fournisseur SMS, l'expiration OTP de 10 minutes et la protection anti-abus/CAPTCHA doivent être configurés dans Supabase avant activation publique.

## Migrations et déploiement

Les 21 fichiers SQL locaux ont été appliqués sur le projet Supabase TEST `efwkgksgpcwjcjbzwtia`, après autorisation explicite, puis enregistrés dans l'historique des migrations. Les contrôles de structure, RLS, privilèges et stockage ont été exécutés. Aucun candidat réel ne doit être dirigé vers TEST. Toute migration vers PRODUCTION exige une autorisation et une recette distinctes.

Le `netlify.toml` lance `npm run build`, publie `site/` et expose uniquement `netlify/functions/`. Aucun changement de site Netlify ni déploiement n'a été effectué. La connexion au compte Netlify est confirmée ; la création et la configuration du site TEST distinct restent à faire. Les tests réels Auth/SMS, paiements, Storage, comptes et parcours candidat restent à réaliser sur l'environnement de recette.


## Remédiations sécurité ciblées — 9 décembre 2026

Après autorisation explicite de la Direction, des corrections ont été appliquées et vérifiées dans les bases TEST et PRODUCTION. Le rapport complet et les limites restantes sont dans `docs/AUDIT_LECTURE_SEULE_SECURITE_2026-12-09_COMPLEMENT.md` et `docs/ETAT_EXECUTION_PLAN_MAITRE_2026-12-09.md`. Les scripts de traçabilité sont dans `docs/remediation-applied/` et sont déjà exécutés : ne pas les rejouer. La protection Auth contre les mots de passe compromis et la recette E2E multi-comptes du mode veille restent à finaliser.
