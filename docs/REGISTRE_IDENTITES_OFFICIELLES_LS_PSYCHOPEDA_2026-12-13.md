# Registre des identités officielles — LS-PSYCHOPEDA

Date de référence : 13 décembre 2026.

## Répartition officielle des adresses

| Adresse | Fonction | Compte candidat ? | Administrateur ? |
|---|---|---:|---:|
| lspsychopeda.contact@gmail.com | Compte institutionnel officiel du site LS-PSYCHOPEDA | Non | Non |
| agnimeladouaikpajb8@gmail.com | Compte du propriétaire du site | Oui | Oui — administrateur principal |

## Règles d'utilisation

- L'adresse institutionnelle sert à identifier la plateforme et à recevoir les notifications administratives obligatoires. Elle ne doit jamais être présentée comme le compte candidat du propriétaire.
- L'adresse du propriétaire est à la fois son compte administrateur principal et son compte candidat.
- Les deux adresses restent les destinataires administratifs des notifications de demandes, selon la configuration de notification validée.
- L'identité et les droits d'accès sont deux notions distinctes : ne pas accorder de droits administrateur au compte institutionnel par simple déduction de son adresse.
- Ne pas supprimer ni désactiver un compte Auth existant sans procédure de migration/révocation et vérification des sessions.

## État observé dans Supabase au 13 décembre 2026

### TEST — projet `efwkgksgpcwjcjbzwtia`

- Le compte Auth `lspsychopeda.contact@gmail.com` existe, mais il a été créé à tort comme compte de recette candidat ; son e-mail n'était pas confirmé lors du contrôle.
- Son profil existant porte encore le rôle technique `candidate` et le nom « Candidat de test LS-PSYCHOPEDA ». Cette donnée historique ne change pas sa classification officielle : compte institutionnel, non candidat. Ne pas utiliser ce compte pour la recette candidat.
- Aucun compte Auth `agnimeladouaikpajb8@gmail.com` n'était présent dans TEST au moment du contrôle.
- Le registre privé `private.platform_identity_registry` consigne les fonctions officielles et la présence Auth observée.

### PRODUCTION — projet `gsjuduwnqnrpaxrekiwc`

- Le compte `agnimeladouaikpajb8@gmail.com` existe et son profil porte le rôle `admin`. Le registre consigne également sa fonction de candidat.
- Aucun compte Auth `lspsychopeda.contact@gmail.com` n'était présent lors du contrôle.
- Aucun droit d'accès ni rôle de profil n'a été modifié par l'enregistrement de ce registre.

## Sécurité et recette

- Le registre est conservé dans le schéma privé Supabase `private`, avec RLS activée et privilèges réservés à `service_role`.
- Les statuts de présence Auth sont un instantané daté, pas une garantie permanente.
- Le compte de recette candidat doit être celui du propriétaire `agnimeladouaikpajb8@gmail.com`, dans l'environnement TEST, après création/confirmation et vérification des droits compatibles avec son double usage administrateur/candidat.
- Ne jamais confondre une inscription de test avec une inscription réelle.
- TEST validé d'abord, PRODUCTION ensuite, inscriptions seulement sur décision du propriétaire.


## Mise à jour après création du compte propriétaire candidat — 13 décembre 2026, 06:34 UTC

- Supabase TEST : le compte Auth `agnimeladouaikpajb8@gmail.com` a été créé avec l'identifiant `b77d51ea-f886-4dd5-af5b-eb941f4bc173`.
- Le profil correspondant existe et porte actuellement le rôle technique `candidate`, ce qui permet de commencer la recette du parcours candidat. Le rôle de production n'a pas été modifié.
- L'adresse n'est pas encore confirmée (`email_confirmed_at = null`). Les journaux Auth enregistrent une demande de confirmation acceptée (HTTP 200) et un événement `mail.send` vers cette adresse depuis le sender Supabase par défaut. Cela ne constitue pas une preuve de réception dans la boîte Gmail.
- Le propriétaire doit ouvrir le message de confirmation dans sa boîte de réception ou ses courriers indésirables. Après confirmation, la connexion devra être testée avec un mot de passe défini par le propriétaire.
- Le workflow GitHub temporaire de création a été supprimé après exécution. Aucun mot de passe ni jeton de session n'a été stocké dans le dépôt.
- Aucun envoi Resend administratif, aucune demande publique et aucune inscription réelle n'ont été lancés.
