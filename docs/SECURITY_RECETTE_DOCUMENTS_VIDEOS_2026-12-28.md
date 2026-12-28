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

## État

- Préparation du correctif : documentée.
- Application Supabase TEST : en attente de l'opération de migration dédiée.
- Validation par profils réels : partielle ; le profil candidat secondaire existe, mais aucun agent financier n'est disponible dans les données TEST.
- Exécution GitHub Actions : à confirmer par un run réel.
- PRODUCTION : aucune modification effectuée.
