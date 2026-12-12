# État de finalisation TEST — authentification e-mail, quota et notifications

Date : 12 décembre 2026  
Dépôt : `LS-PSYCHOPEDA27/ls-psychopeda-portal-test`  
Branche : `fix/email-only-service-requests`  
Commit parent audité : `0829a0bb62c2dba3863ebf2c8fc314b6c7dbe76d`

## Périmètre autorisé
Travail limité à l'environnement TEST et à la branche de travail ci-dessus. Aucun accès ni changement sur le dépôt officiel, Supabase PRODUCTION ou les inscriptions réelles. La PR n°13 reste ouverte, en brouillon et non fusionnée.

## Constat vérifié dans le dépôt

### 1. Auscultation et authentification e-mail
- L'espace candidat utilise Supabase Auth par e-mail et mot de passe.
- Le formulaire d'Auscultation conserve un champ téléphone obligatoire.
- Le code navigateur transmet encore un numéro de téléphone dans la demande.
- Le handler historique Netlify exige une confirmation téléphonique, mais le site appelle l'Edge Function Supabase `submit-diagnostic`.
- Le code source de cette Edge Function active n'est pas présent dans le dépôt.

**Conclusion :** le parcours Auscultation n'est pas encore démontré comme entièrement compatible avec l'identité e-mail. Ne pas retirer simplement le champ ou modifier le contrat sans examiner le handler Supabase actif.

### 2. Quota des deux essais gratuits
- Le frontend de l'espace exercices utilise la session Supabase du candidat et un jeton d'accès.
- Il présente un quota de deux essais.
- Les fonctions Netlify historiques reposent encore sur la confirmation et le numéro de téléphone.
- Les sources des Edge Functions Supabase actives `daily-exercise-quota`, `daily-exercise-submit` et `daily-exercise-correction` ne sont pas présentes dans le dépôt.

**Conclusion :** le quota serveur par identité e-mail n'est pas vérifiable à partir du dépôt seul. La limitation affichée côté navigateur ne suffit pas à prouver l'application serveur.

### 3. Notifications e-mail et webhook
- Le formulaire public appelle directement l'Edge Function Supabase `submit-service-request`.
- Le handler historique Netlify n'est pas le chemin d'exécution utilisé par ce formulaire.
- La source de l'Edge Function Supabase active n'est pas présente dans le dépôt.
- Aucune preuve dans le code versionné ne permet de confirmer l'envoi des deux e-mails obligatoires ni l'appel au webhook WhatsApp n8n.

**Conclusion :** les notifications et le webhook ne doivent pas être déclarés opérationnels avant inspection et test du handler actif.

## Éléments nécessaires pour terminer les corrections
Fournir les sources exportées depuis **Supabase TEST uniquement** des fonctions suivantes :
1. `submit-diagnostic`
2. `daily-exercise-quota`
3. `daily-exercise-submit`
4. `daily-exercise-correction`
5. `submit-service-request`

Après réception, les corrections pourront être préparées et testées sur TEST :
- supprimer la dépendance téléphone/SMS des parcours concernés et utiliser l'identité e-mail authentifiée ;
- imposer côté serveur deux essais gratuits au total selon la règle métier confirmée ;
- après insertion réussie d'une demande, déclencher les deux notifications e-mail obligatoires vers `ls-psychopeda.contact@gmail.com` et `agnimeladouaikpajb8@gmail.com` ;
- appeler `WHATSAPP_WEBHOOK_URL` si configurée, sans laisser un échec du webhook bloquer les e-mails (traitement indépendant avec `Promise.allSettled`) ;
- ajouter/adapter les tests automatisés, puis réaliser des essais fonctionnels réels sur TEST.

## État de validation
- Authentification e-mail de l'Auscultation : **à démontrer**.
- Quota serveur par e-mail : **à démontrer**.
- Notifications e-mail : **à démontrer**.
- Webhook WhatsApp : **à démontrer**.
- Inscriptions réelles : **fermées**.
- Dépôt officiel et Supabase PRODUCTION : **intacts et hors périmètre**.
- PR n°13 : **ne pas fusionner**.

Ce document consigne les constats et les dépendances manquantes. Il ne constitue pas une validation fonctionnelle ni une autorisation de déploiement en production.
