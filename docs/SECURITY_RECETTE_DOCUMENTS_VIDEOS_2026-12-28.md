# Recette de sécurité TEST — documents, vidéos et workflows

Date : 2026-12-28  
Branche : `sec-remediation-20261227`  
Périmètre : projet Supabase TEST uniquement (`efwkgksgpcwjcjbzwtia`).

## Corrections préparées

1. Les contrôles `private.candidate_can_access_content_level` et `private.candidate_can_access_document` utilisaient uniquement `profiles.role = 'candidate'`.
2. Ils sont remplacés pour appeler `private.has_profile_role(user_id, 'candidate')`, qui prend en charge le rôle principal et le tableau `roles[]` sans référencer directement une colonne optionnelle.
3. Les règles de paiement restent inchangées : inscription approuvée, inscription réglée lorsqu'elle est due, paiements confirmés et vérifiés, seuil partiel de 10 000 F CFA et seuil complet de 20 000 F CFA.
4. La migration est destinée à TEST. Elle ne doit pas être copiée directement en PRODUCTION sans adaptation et tests séparés.

## Constat de données de test

Le contrôle agrégé TEST a relevé :
- 1 profil avec rôle principal candidat ;
- 2 profils avec rôle principal administrateur ;
- 0 agent financier identifié ;
- 1 profil portant le rôle candidat dans `roles[]` sans avoir `role='candidate'`.

Ce dernier cas permet de vérifier que le helper reconnaît bien les rôles secondaires sans créer de compte artificiel. Aucun identifiant personnel n'est consigné dans ce rapport.

## Recette d'accès

| Cas | Résultat attendu |
|---|---|
| Sans jeton / jeton invalide | 401 |
| Compte non candidat | 403 |
| Candidat en veille | Aucun contenu protégé |
| Candidat actif sans inscription approuvée | Aucun contenu de formation |
| Candidat avec moins de 10 000 F CFA confirmés et vérifiés | Refus du niveau partiel et complet |
| Candidat avec au moins 10 000 F CFA | Niveau partiel autorisé, complet refusé avant 20 000 F CFA |
| Candidat avec au moins 20 000 F CFA | Niveau complet autorisé |
| Document Premium sans ligne d'accès Premium active | Refus |
| Document Premium avec droit actif non expiré | Autorisé |
| Droit Premium expiré ou inactif | Refus |
| Agent financier sur action réservée à l'administrateur | 403 |
| Administrateur | Accès administratif autorisé |

Les cas nécessitant des paiements ou des droits réels ne doivent être exécutés qu'avec des dossiers de test préexistants et explicitement autorisés. Ne pas créer de faux paiements ou de faux candidats.

## Stockage et chemins

Le stockage TEST doit rester privé. La politique de lecture `documents_storage_read_entitled` exige un administrateur ou un droit documentaire calculé par `private.candidate_can_access_document`, avec correspondance exacte entre `documents.storage_path` et `storage.objects.name`.

La recette doit vérifier les deux chemins :
- téléchargement par le chemin Storage authentifié (pas d'URL publique) ;
- accès direct à l'URL publique ou à un chemin d'un autre utilisateur : refus.

Une URL signée, si elle est utilisée par l'interface, doit être créée seulement après vérification du droit et avoir une durée courte. Le code actuellement audité pour `candidate-list-videos` renvoie `playback_url` de la vidéothèque ; pour les fournisseurs externes, une URL non répertoriée peut être partagée après consultation. Ce risque n'est pas éliminé par la seule RLS.

## Vidéos

La fonction TEST `candidate-list-videos` authentifie le candidat puis lit `video_library` avec son jeton utilisateur. La RLS filtre les vidéos publiées selon `free`, `partial` et `full`. La fonction est active en TEST. Son équivalent n'a pas été retrouvé dans la liste Edge PRODUCTION lors de l'audit : ne pas déployer automatiquement.

## Workflow CI

Le workflow `.github/workflows/security-recette-test.yml` est déclenché par push sur la branche de remédiation et par pull request vers `main`. Il exécute `npm run build`, puis `deno check` sur la fonction de vidéos et la fonction d'activation du compte. Un fichier de workflow n'est pas une preuve de réussite : la validation ne sera acquise qu'après une exécution GitHub Actions réelle et l'examen de ses jobs.

## Preuves de validation TEST

- Migration appliquée par l'outil de migration Supabase, avec succès.
- Version enregistrée dans l'historique Supabase : `20261228222206`.
- Nom enregistré : `20261228150000_normalize_candidate_document_access_roles`.
- Vérification transactionnelle sans écriture de données : le profil réel qui possède le rôle candidat secondaire est reconnu par le helper (`true`).
- Pour ce même profil, les droits gratuit, partiel et complet sont tous refusés par la fonction d'accès aux contenus dans le contexte testé ; aucun droit de formation n'a été accordé.
- L'accès à un identifiant de document inexistant est refusé.
- Les définitions des deux fonctions confirment l'utilisation de `private.has_profile_role`.
- Les RPC sensibles `admin_verify_payment` et `admin_grant_premium_access` restent exécutables uniquement par `service_role` dans TEST.
- Les buckets TEST `payment-proofs` et `premium-documents` sont privés. La politique de lecture documentaire associe le chemin Storage à `documents.storage_path` et à la fonction d'autorisation.
- Le portail crée un lien signé de 60 secondes pour ouvrir un document. Ce contrôle est utile, mais doit encore être testé avec un vrai compte autorisé et un vrai objet de test existant.

## Résultat CI observé

Le premier run réel `52398194767` a échoué. Il a exécuté 115 tests : 113 réussis et 2 échoués. Les deux échecs venaient d'assertions obsolètes :
- le test du tableau de bord ne connaissait pas l'onglet `finance`, pourtant présent dans le portail ;
- le test d'activation email exigeait encore `candidate_service_requests` et `inscriptions`, alors que le flux email actuel crée un profil candidat sans préinscription obligatoire et ne crée pas de paiement ni de droit de formation.

Ces assertions ont été réalignées sur le comportement actuel. Un test supplémentaire vérifie la migration de contrôle des rôles. Les exécutions suivantes déclenchées par les commits intermédiaires ont été annulées par la règle de concurrence du workflow ; elles ne constituent pas des validations. Le prochain run complet doit être examiné jusqu'à son résultat final, y compris les contrôles Deno.

## Écarts PRODUCTION à traiter séparément

- Les buckets PRODUCTION sont `ls-ressources`, `ls-premium`, `ls-payment-proofs`, `diagnostic-payment-proofs` et `ls-archives-v2`, tous privés.
- Les politiques de stockage PRODUCTION examinées ne comportent pas de politique de lecture équivalente à TEST pour le bucket `ls-ressources`. Les téléchargements de documents non Premium de ce bucket risquent donc d'être refusés.
- La politique de lecture de la table `documents` en PRODUCTION autorise les profils dont le rôle principal n'est pas `candidate` à lire les documents non Premium, sans exiger le contrôle d'inscription/formation. Cette portée est plus large que la politique TEST et doit être resserrée après examen des besoins administratifs.
- La fonction Edge `candidate-list-videos` est active en TEST, mais absente de la liste des fonctions PRODUCTION consultée.
- Les vidéos TEST renvoient une URL externe `playback_url`. Les liens YouTube non répertoriés ou les liens de fournisseurs externes peuvent être partagés après accès. La RLS ne révoque pas ces liens.
- Aucun de ces écarts PRODUCTION n'a été modifié.

## État

- Correction SQL de contrôle des rôles : appliquée et vérifiée en TEST.
- Fichiers de migration GitHub : renommés pour faire correspondre leur préfixe de version à l'historique TEST.
- Recette documentée et tests unitaires corrigés.
- Validation CI complète : en attente du prochain run non annulé.
- Tests de téléchargement avec un objet réel, et tests complets des cinq profils : non exécutés, car ils nécessitent des identités/objets de recette existants ou autorisés.
- PRODUCTION : aucune modification effectuée.
