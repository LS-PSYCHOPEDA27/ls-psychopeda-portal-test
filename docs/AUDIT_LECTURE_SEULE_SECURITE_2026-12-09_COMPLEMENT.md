# Audit complémentaire en lecture seule — sécurité et privilèges

Date de contrôle : 9 décembre 2026, vers 10:40–10:45 UTC  
Périmètre : Supabase PRODUCTION (`gsjuduwnqnrpaxrekiwc`) et TEST (`efwkgksgpcwjcjbzwtia`).  
Mode initial : audit en lecture seule. Une phase de remédiation ciblée a ensuite été autorisée explicitement par la Direction et exécutée le 9 décembre 2026 ; son détail figure en section 7.

## 1. Synthèse exécutive

**Homologation sécurité non prononcée.** L'audit a mis en évidence un risque important de suppression de données par privilège `TRUNCATE`, une matrice de privilèges par défaut trop large, une vérification incomplète du mode veille sur les ressources Premium en PRODUCTION et des alertes Auth/RLS à traiter.

Les constats ci-dessous décrivent l’état observé avant correction. Les corrections effectivement appliquées et vérifiées sont consignées en section 7. Les points non corrigés restent explicitement listés.

## 2. PRODUCTION — constats confirmés

### 2.1 Risque prioritaire : TRUNCATE sur les préinscriptions historiques

- `public.candidate_pre_registrations` a RLS activée et une policy `ALL` limitée à `private.is_admin()`.
- Malgré cette policy, le rôle `authenticated` possède directement le privilège SQL `TRUNCATE` sur cette table. RLS ne filtre pas `TRUNCATE`.
- Le contrôle des volumes confirme actuellement **7 préinscriptions**, **7 demandes de diagnostic** et **0 inscription** dans les tables correspondantes.
- Une session authentifiée compromise ou malveillante pourrait donc contourner la policy RLS et vider la table des préinscriptions.

**Classement : critique avant correction. CORRIGÉ.** Les privilèges `TRUNCATE`, `REFERENCES`, `TRIGGER` et `MAINTAIN` ont été retirés à `authenticated` sur cette table. Vérification après correction : les quatre contrôles renvoient `false`. Les sept dossiers historiques sont toujours présents.

### 2.2 Privilèges par défaut trop étendus

Les catalogues PostgreSQL révèlent des ACL par défaut globales pour les propriétaires `postgres` et `supabase_admin` :

- sur les nouvelles tables, `anon` et `authenticated` reçoivent des privilèges étendus, notamment `DELETE`, `INSERT`, `MAINTAIN`, `REFERENCES`, `SELECT`, `TRIGGER`, `TRUNCATE` et `UPDATE` ;
- sur les nouvelles fonctions, `anon` et `authenticated` reçoivent `EXECUTE` par défaut ;
- les séquences ont également des droits par défaut pour ces rôles.

Ce réglage explique la présence de droits excessifs sur certaines tables TEST et crée un risque de réapparition lors de futures migrations.

**Classement : critique de gouvernance des privilèges.** Il faut établir une matrice explicite par type de table/fonction/séquence et par propriétaire, puis retirer les ACL par défaut trop permissives. Les grants fonctionnels nécessaires devront être accordés explicitement objet par objet. Ne pas lancer un `REVOKE ALL` global avant l'inventaire des appels applicatifs et des rôles de service.

### 2.3 Fonctions SECURITY DEFINER exposées aux comptes authentifiés

Deux fonctions publiques SECURITY DEFINER sont exécutables par `authenticated` :

- `claim_candidate_pre_registration()` : vérifie l'authentification, le téléphone ivoirien vérifié dans le JWT, le téléphone correspondant et le statut prévalidé avant de rattacher le dossier ; l'appel est idempotent.
- `set_candidate_access_mode(p_user_id, p_mode, p_reason)` : vérifie à l'intérieur de la fonction `private.is_admin()` avant de changer le mode d'accès.

Le linter signale les deux expositions. Les définitions consultées contiennent des contrôles d'autorisation, mais le droit EXECUTE reste plus large que nécessaire et doit être documenté/resserré selon le parcours réel. `search_path` est fixé à vide, ce qui est un garde-fou positif.

**À justifier avant homologation :** les deux fonctions restent exécutables par `authenticated`. Les définitions ont été inspectées : `claim_candidate_pre_registration()` contrôle le JWT téléphone vérifié et le rattachement du dossier prévalidé ; `set_candidate_access_mode()` exige `private.is_admin()` en interne. Leur exposition est intentionnelle au regard du parcours, mais le linter continue de signaler ces RPC SECURITY DEFINER. Ne pas les révoquer sans remplacer le parcours candidat et le panneau admin.

### 2.4 Mode veille et Coffre-fort Premium

- Les buckets PRODUCTION contrôlés (`diagnostic-payment-proofs`, `ls-archives-v2`, `ls-payment-proofs`, `ls-premium`, `ls-ressources`) sont tous privés (`public=false`).
- La policy Storage `ls_premium_read_authorized` vérifie le document Premium, le bénéficiaire, l'accès actif et l'expiration.
- La policy de lecture de `public.documents` vérifie également l'accès Premium et son expiration.
- En revanche, aucune des deux expressions observées ne vérifie explicitement `profiles.access_mode='active'`.

**CORRIGÉ sur PRODUCTION :** la policy `documents_read_entitled_admin` exige désormais `profiles.access_mode = active` pour les candidats ; les comptes non-candidats conservent leur accès antérieur aux documents non Premium. La policy Storage `ls_premium_read_authorized` exige également le mode `active` et un entitlement Premium actif/non expiré. Les administrateurs conservent l’accès. Le test E2E multi-comptes reste à réaliser.

### 2.5 Avertissements du linter PRODUCTION

- Sécurité : 4 tables RLS sans policy (`daily_exercise_attempts`, `diagnostic_requests`, `homologation_test_results`, `homologation_test_runs`). Les contrôles de privilèges consultés montrent que les rôles clients n'ont pas de droits directs sur ces tables ; l'accès est réservé au serveur. À maintenir ainsi et à documenter.
- Sécurité : 2 fonctions SECURITY DEFINER exécutables par `authenticated` (voir 2.3).
- Auth : protection contre les mots de passe compromis désactivée.
- Performance : 8 clés étrangères sans index couvrant, 2 index non utilisés et 16 combinaisons de policies permissives multiples.

Les policies multiples ne doivent pas être fusionnées mécaniquement : leurs conditions `admin`, `finance`, `gestion pédagogique` et `candidat` ne sont pas toutes équivalentes.

## 3. TEST — constats confirmés

### 3.1 Privilèges TRUNCATE sur des tables exposées

Le rôle `anon` et/ou `authenticated` dispose de `TRUNCATE` sur :

- `announcements` (anon et authenticated) ;
- `lessons` (anon et authenticated) ;
- `premium_access` (anon et authenticated) ;
- `homework_assignments` (authenticated) ;
- `homework_submissions` (authenticated) ;
- `support_ticket_messages` (authenticated) ;
- `support_tickets` (authenticated) ;
- `video_library` (authenticated).

`TRUNCATE` contourne RLS. Ces droits doivent être supprimés avant de créer des comptes de recette ou d'importer des données réelles.

### 3.2 Table `premium_access`

`anon` et `authenticated` possèdent des droits directs très étendus sur `public.premium_access`, y compris `TRUNCATE`. La policy fonctionnelle observée est une policy SELECT propriétaire/admin ; les écritures applicatives doivent passer par les fonctions/endpoints serveur autorisés.

**CORRIGÉ sur TEST :** tous les privilèges ont été retirés à `anon` sur `premium_access`; `authenticated` conserve uniquement `SELECT`. Vérification : `anon` ne peut ni lire ni écrire ; `authenticated` peut lire mais ne peut pas insérer, modifier ou supprimer. Les écritures restent réservées au circuit serveur/admin prévu.

### 3.3 Tables RLS sans policy

Le linter signale 8 tables :

- schéma `private` : `daily_exercise_attempt_events`, `daily_exercise_submissions`, `daily_exercise_visitor_quota` ;
- schéma `public` : `daily_exercises`, `payment_adjustment_requests`, `prospect_attribution_events`, `urgent_engine_campaigns`, `urgent_engine_reservations`.

Le schéma `private` n'est pas accessible en USAGE à `anon` ni à `authenticated`. Pour les tables publiques concernées, les grants consultés n'accordent pas d'accès direct aux rôles clients. Le modèle semble donc « serveur uniquement », mais il faut maintenir et tester cette frontière ; ne pas créer des policies permissives uniquement pour faire disparaître le linter.

### 3.4 Stockage TEST

Les buckets `payment-proofs` et `premium-documents` sont privés. La policy Storage de `premium-documents` s'appuie sur l'existence d'une ligne `documents` lisible ; elle dépend donc de la policy RLS de `documents` pour filtrer les candidats. Il faut confirmer ce comportement par un test E2E multi-comptes (propriétaire, candidat non bénéficiaire, administrateur) avant homologation. Aucun test de téléchargement réel n'a été exécuté.

### 3.5 Volumétrie et migrations TEST

- 33 migrations TEST enregistrées ; 21 fichiers SQL locaux appliqués dans le lot de travail, sans rejouer les migrations.
- 24 tables publiques TEST ; 3 exercices quotidiens de démonstration sont présents ; les tables des nouveaux modules restent sans dossiers candidats réels.
- Le linter sécurité signale 8 tables RLS sans policy (voir 3.3). Les contrôles de privilèges montrent que les tables de journalisation privées restent réservées à `service_role`.

## 4. Différences structurelles confirmées

- PRODUCTION : 18 migrations, 15 tables publiques à l'audit antérieur ; TEST : 33 migrations, 24 tables publiques.
- `premium_access.id` : UUID en PRODUCTION, bigint en TEST.
- `payments.amount` : numeric en PRODUCTION, integer en TEST.
- Les colonnes des cours, leçons, annonces, inscriptions, paiements et documents divergent également.
- Les buckets et policies Storage diffèrent.

**Interdiction technique :** ne pas appliquer en bloc les migrations TEST en PRODUCTION. Construire un plan de compatibilité table par table et vérifier les dépendances du code de production.

## 5. Netlify et fonctions

- Le profil de navigation connecté ne signale que Google ; Netlify n'est pas connecté.
- Aucun outil de gestion Netlify n'est disponible dans les connecteurs actifs de cette session.
- Les listes Supabase Edge Functions PRODUCTION et TEST sont vides.
- Aucune configuration Netlify, variable, fonction ou publication n'a été modifiée.

La configuration Netlify ne peut donc pas être homologuée tant que l'accès Netlify n'est pas établi. Ne pas tenter de déploiement via le site public.

## 6. Plan d'action soumis à autorisation / dépendances

1. **PRODUCTION — TERMINÉ :** retirer les privilèges structurels sur `candidate_pre_registrations` ; les 7 dossiers sont toujours présents.
2. **TEST — TERMINÉ :** privilèges structurels retirés des tables `public` et `private` inspectées.
3. **TEST — TERMINÉ :** `premium_access` sans droits pour `anon`, lecture seule pour `authenticated`.
4. **ACL par défaut — PARTIELLEMENT TERMINÉ :** ACL du rôle propriétaire `postgres` corrigées dans les deux projets ; ACL `supabase_admin` encore non modifiables avec les droits SQL disponibles.
5. **Priorité 1 :** appliquer, après autorisation spécifique, le verrou mode veille sur `documents` et `ls-premium` en PRODUCTION.
6. **Priorité 1 :** examiner les deux SECURITY DEFINER et les privilèges EXECUTE ; conserver les appels indispensables.
7. **EN ATTENTE :** activer la protection des mots de passe compromis dans le Dashboard Supabase Auth.
8. **Priorité 2 :** examiner les 16 groupes de policies multiples, les 8 FK non indexées et les 2 index inutilisés.
9. **Après connexion Netlify :** inspecter site, fonctions, variables et paramètres en lecture seule, puis seulement configurer un site TEST isolé après autorisation.
10. **Homologation :** tests Auth/SMS, paiement manuel, droits partiels/pleins, mode veille, Storage, services, support, devoirs, vidéos, concurrence Moteur d'urgence, sauvegarde/restauration et mobile.

## 7. Proposition initiale de remédiation — remplacée

- `docs/remediation-pending/20261209_revoke_truncate_and_premium_grants.sql`

Ce fichier est une proposition à revoir. Il ne doit pas être exécuté tant que l'autorisation et le plan de vérification ne sont pas confirmés.

## 8. Conclusion

L'audit en lecture seule a avancé et a identifié des risques qui n'étaient pas visibles dans le simple état du linter. La priorité est désormais la suppression contrôlée des privilèges `TRUNCATE`, puis le traitement des ACL par défaut et du verrou mode veille. **Aucune base n'a été modifiée pendant cet audit ; aucune homologation de sécurité ou autorisation de mise en production n'est délivrée.**


## 9. Journal des corrections autorisées — 9 décembre 2026

L’ordre explicite « corrige ce qui doit être corrigé » a autorisé les corrections ciblées sur TEST et PRODUCTION. Les opérations ci-dessous ont été appliquées par SQL et vérifiées. Elles ne sont pas enregistrées comme migrations dans l’historique Supabase ; les scripts d’audit correspondants sont conservés dans `docs/remediation-applied/`.

### 7.1 PRODUCTION — appliqué et vérifié

- Retrait de `TRUNCATE`, `REFERENCES`, `TRIGGER` et `MAINTAIN` au rôle `authenticated` sur `public.candidate_pre_registrations`. Contrôle final : les quatre privilèges sont `false`.
- Policy `documents_read_entitled_admin` modifiée : un candidat doit avoir `profiles.access_mode = 'active'` pour lire les documents ; les non-candidats conservent l’accès antérieur aux documents non Premium ; l’admin conserve son accès ; les documents Premium nécessitent toujours un entitlement actif et non expiré.
- Policy Storage `ls_premium_read_authorized` modifiée : bucket `ls-premium`, candidat en mode `active`, document Premium et entitlement actif/non expiré ; accès admin conservé.
- ACL par défaut du rôle propriétaire `postgres` corrigées dans le schéma `public` : retrait de `TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN` pour `anon` et `authenticated` sur les nouvelles tables ; retrait d’`EXECUTE` par défaut pour `PUBLIC`, `anon` et `authenticated` sur les nouvelles fonctions.
- Vérification des données historiques : **7 préinscriptions toujours présentes**. Aucun dossier n’a été modifié ou supprimé.

### 7.2 TEST — appliqué et vérifié

- Retrait des privilèges structurels `TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN` aux rôles `anon` et `authenticated` sur les tables `public` et `private`. Contrôle final : aucun privilège structurel résiduel dans les tables inspectées.
- `public.premium_access` : retrait de tous les droits à `anon` ; `authenticated` conserve uniquement `SELECT`. Contrôle final : aucun droit d’insertion, modification ou suppression pour les candidats.
- ACL par défaut du rôle propriétaire `postgres` corrigées comme en PRODUCTION.

### 7.3 Limites et points encore ouverts

- Les ACL par défaut du rôle système `supabase_admin` n’ont pas pu être modifiées avec les privilèges du compte SQL disponible (`permission denied to change default privileges`). Les tables applicatives actuellement inventoriées sont toutes détenues par `postgres` ; les ACL par défaut de `postgres`, utilisées pour ces objets, ont été corrigées. Revoir ce point si des objets applicatifs sont créés sous `supabase_admin`.
- Le linter PRODUCTION signale encore les deux fonctions SECURITY DEFINER exposées à `authenticated` ; leurs contrôles internes ont été vérifiés et leur exposition est liée aux parcours candidat/admin.
- La protection contre les mots de passe compromis reste désactivée ; elle doit être activée dans les paramètres Auth du Dashboard Supabase. Aucun outil de configuration Auth n’est disponible dans la session.
- Les policies sans accès client direct (journaux serveur) restent sans policy RLS : ne pas les rendre accessibles pour satisfaire artificiellement le linter.
- Aucun test E2E multi-comptes de téléchargement en mode `watch` n’a encore été exécuté ; la policy a été vérifiée dans le catalogue, pas via un candidat réel.
- Sur TEST, les trois avertissements `multiple_permissive_policies` de `announcements`, `courses` et `lessons` ont été supprimés par consolidation des seules policies SELECT après conservation exacte des branches admin/candidat/public ; le linter TEST ne signale plus ces trois avertissements. Les 14 FK sans index couvrant et 19 index non utilisés restent à examiner après collecte de statistiques réelles. Sur PRODUCTION, 16 groupes de policies permissives et 8 FK non indexées restent à analyser sans fusion mécanique.
- Netlify n’est pas encore connecté. Aucune configuration ni aucun déploiement n’a été effectué.
