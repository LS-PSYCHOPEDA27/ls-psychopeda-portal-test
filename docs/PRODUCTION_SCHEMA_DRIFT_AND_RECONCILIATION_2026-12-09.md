# Audit de divergence Supabase PRODUCTION / TEST — 9 décembre 2026

## Périmètre et précaution

Audit réalisé en lecture seule. Aucun SQL n'a été appliqué à PRODUCTION. Aucun objet, dossier, paiement, justificatif ou utilisateur n'a été modifié.

| Indicateur | PRODUCTION | TEST |
|---|---:|---:|
| Migrations enregistrées | 18 | 32 |
| Tables publiques | 15 | 24 |
| Tables publiques avec RLS | 15 | 24 |
| Fonctions SECURITY DEFINER publiques | 10 | 22 |
| Profils | 2 | 0 |
| Inscriptions | 0 | 0 |
| Paiements | 0 | 0 |
| Demandes d'Auscultation | 7 | 0 |
| Préinscriptions historiques | 7 | Table non créée dans TEST |
| Cours / leçons / documents / annonces | 0 | 0 |

Les 7 préinscriptions et les 7 demandes d'Auscultation de PRODUCTION sont des données réelles à préserver. Les 14 lignes de l'espace de contrôle d'homologation restent également à préserver.

## Divergences de schéma observées

| Table | PRODUCTION | TEST / code actuel | Conséquence |
|---|---|---|---|
| `announcements` | `content`, `published` | `body`, `audience`, `is_published`, `publish_at`, `expires_at`, `created_by`, `updated_at` | Le code vitrine/admin ne peut pas être basculé sans adaptation additive et reprise des colonnes. |
| `courses` | `title`, `description`, `is_published`, `created_at` | ajoute `subject`, `formation`, `access_level`, `sort_order`, `updated_at` | Les filtres de cours et droits par formation ne sont pas compatibles sans migration. |
| `lessons` | `content`, `media_url`, `position` | `body_md`, `access_level`, `is_published`, `updated_at` | Risque de requêtes en erreur et de visibilité incohérente. |
| `documents` | `storage_path`, `is_premium` | ajoute `access_level`, `course_id` | Le modèle d'accès aux documents doit être harmonisé sans supprimer les anciens champs. |
| `inscriptions` | `user_id`, `formation`, `status`, `created_at` | ajoute frais, scolarité, validation admin, notes et attribution | Le workflow d'approbation ne peut pas être migré tel quel. |
| `payments` | `amount numeric`, `user_id NOT NULL`, `reference` nullable, champs de paiement plus anciens | `amount integer`, `user_id` nullable, `reference` non nul, liens service/inscription et données opérateur | Ne pas modifier type ou nullabilité à l'aveugle ; adapter les contraintes et conserver les anciennes colonnes. |
| `profiles` | comprend notamment `email`, `candidate_code`, horodatage et auteur du mode, solde dû | TEST possède un sous-ensemble différent | Les requêtes doivent utiliser des colonnes réellement présentes ou une migration additive ciblée. |
| `diagnostic_requests` | demandes existantes et champs de paiement/admin plus anciens | champs de provenance UTM et workflow local | Ajouter les champs manquants sans réécrire les 7 dossiers. |
| `premium_access` | clé primaire `uuid`, `active` par défaut false | clé primaire de type bigint, défaut actif différent | Ne pas copier la définition TEST ni convertir la clé primaire de PRODUCTION. Adapter le code aux UUID de PRODUCTION. |
| `candidate_pre_registrations` | table existante avec 7 dossiers historiques | absente de TEST | Conserver intégralement ; ne pas la recréer, vider ou remplacer. |
| `daily_exercise_attempts`, `plan_cadenas`, tables d'homologation | présentes en PRODUCTION | modèle de test différent ou absent | Reprendre l'historique et les fonctions au cas par cas ; ne pas rejouer les migrations de test aveuglément. |

## Storage

- PRODUCTION possède cinq buckets privés : `diagnostic-payment-proofs`, `ls-archives-v2`, `ls-payment-proofs`, `ls-premium`, `ls-ressources`.
- TEST utilise deux buckets privés de recette : `payment-proofs` et `premium-documents`.
- Le build local accepte désormais `PUBLIC_PAYMENT_PROOF_BUCKET` et `PUBLIC_PREMIUM_DOCUMENTS_BUCKET`. Les valeurs par défaut PRODUCTION sont `ls-payment-proofs` et `ls-premium`; celles de TEST restent `payment-proofs` et `premium-documents`.
- Les politiques de Storage et les liens signés doivent être revalidés avec les vrais noms de buckets avant déploiement.

## Point de sécurité critique — mode veille et téléchargements

Les politiques PRODUCTION de `public.documents` et du bucket `ls-premium` autorisent la lecture selon `is_premium` / `premium_access`, mais ne vérifient pas explicitement que `profiles.access_mode='active'`. Le contrôle des cours/leçons est plus strict, mais le chemin de téléchargement Premium peut donc ne pas appliquer la règle demandée de suspension en mode veille.

TEST possède déjà `private.candidate_is_active()` et les règles documents/Storage y ajoutent ce contrôle. La correction PRODUCTION préparée, non appliquée, est :
`docs/migrations-production-pending/20261209_mode_veille_download_lockdown.sql`.

**Cette correction doit être relue et autorisée avant toute application PRODUCTION.** Elle vise à conserver les droits admin/personnel tout en exigeant le mode actif pour les téléchargements candidats, en plus du droit Premium.

## Fonctions SECURITY DEFINER PRODUCTION

- `claim_candidate_pre_registration()` est exécutable par `authenticated`, mais son code vérifie l'identité téléphone vérifiée, le dossier prévalidé et l'absence de rattachement ; il rattache uniquement le dossier correspondant à l'utilisateur courant. Il est conservé pour le parcours de préinscription.
- `set_candidate_access_mode(uuid,text,text)` est exécutable par `authenticated`, mais vérifie à l'intérieur que l'appelant est admin avant de modifier le mode d'un autre compte. Le contrôle interne existe ; l'exposition directe peut néanmoins être réduite en la réservant à un endpoint serveur, après vérification de tous les appelants existants.
- `consume_daily_exercise_attempt` est limité à `service_role`, mais son `search_path` doit être examiné/resserré lors de la prochaine migration de sécurité.

## Autres alertes PRODUCTION à traiter

- Protection contre les mots de passe compromis désactivée dans Auth.
- Policies permissives multiples sur `announcements`, `courses`, `lessons`, `inscriptions` et `payments` ; les conditions s'additionnent en OR. Il faut vérifier les chemins d'accès et les rôles avant de consolider.
- Le trigger `protect_profile_privileged_fields` protège les champs sensibles du profil ; `protect_payment_finance_update` protège les champs financiers et l'identité du payeur lors des mises à jour finance.
- Les buckets restent privés. Le bucket `diagnostic-payment-proofs` n'a pas de limite de taille configurée ; une limite et une liste MIME doivent être validées.

## Ordre de rapprochement PRODUCTION proposé

1. Valider les sauvegardes, la restauration testée et le rollback.
2. Appliquer uniquement le correctif mode veille après autorisation spécifique et test.
3. Préparer des migrations additives ciblées pour `announcements`, `courses`, `lessons`, `documents`, `inscriptions`, `payments` et `diagnostic_requests` ; conserver les colonnes historiques.
4. Créer les nouvelles tables manquantes du portail par lots indépendants, avec RLS et grants vérifiés.
5. Paramétrer les noms de buckets PRODUCTION sans renommer ni supprimer les cinq buckets existants.
6. Migrer les sept préinscriptions uniquement si un besoin technique précis est démontré ; préserver les sept lignes et les valeurs `auth_user_id` nulles.
7. Tester un dossier synthétique de bout en bout sans toucher aux dossiers historiques.
8. Comparer chaque table, policy, fonction, grant et bucket avant/après.
9. Obtenir une autorisation explicite pour la migration PRODUCTION, puis une autorisation distincte pour le déploiement public.

## Conclusion

Le projet TEST est un environnement de développement enrichi, mais son schéma n'est pas un clone de PRODUCTION. Il serait dangereux d'appliquer en bloc les migrations TEST à PRODUCTION. La migration doit être adaptée table par table, additive et non destructive, avec préservation des dossiers historiques et contrôle des accès Storage.
