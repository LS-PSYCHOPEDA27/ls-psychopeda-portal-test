# Circuits de paiement partenaires — LS-PSYCHOPEDA TEST

Statut : préparation technique uniquement. Aucun partenariat opérateur n'est déclaré actif, aucun identifiant marchand n'est disponible dans le dépôt et aucun paiement réel n'est simulé.

## Objectif

Préparer une architecture extensible pour Orange Money (prioritaire), Wave et MTN Mobile Money, sans dépendre d'un opérateur unique. Le front-end ne doit jamais appeler directement une API opérateur avec un secret. Toutes les créations de transaction et notifications passent par des Edge Functions Supabase TEST.

## Parcours commun attendu

1. Le candidat connecté et son adresse e-mail vérifiée choisissent le service, le montant autorisé et un canal de paiement.
2. Le serveur vérifie le profil candidat, le dossier/service concerné, le montant calculé côté serveur et l'absence de doublon.
3. Le serveur crée une commande interne unique (\`merchant_order_id\`) et une ligne de tentative de paiement en état \`initiated\`/\`pending\`, avec clé d'idempotence.
4. L'adaptateur du prestataire demande une session de paiement et renvoie uniquement les données nécessaires à la redirection ou à l'affichage d'instructions.
5. Le candidat effectue le paiement dans le parcours hébergé par le prestataire ou sur son application.
6. Le navigateur peut afficher « paiement en cours », mais son retour n'est jamais une preuve d'encaissement.
7. Le webhook serveur vérifie l'authenticité de la notification (signature/HMAC ou mécanisme officiel du prestataire), l'identifiant marchand, la référence, le montant, la devise XOF, le statut final et l'idempotence.
8. Après vérification serveur uniquement, l'événement est journalisé dans \`payment_callback_events\`, puis le paiement peut passer à \`confirmed\`. Les droits sont recalculés côté serveur selon les règles métier existantes.
9. Les événements répétés, hors ordre, incomplets ou incohérents sont journalisés sans double validation ni double attribution de droits.
10. En cas d'échec, d'expiration ou de doute, le paiement reste non confirmé et la Direction peut procéder à une vérification.

## Adaptateurs à préparer

### Orange Money — priorité 1
- Identifiant de canal interne : \`orange_money\`.
- Configuration attendue côté secrets Supabase : identifiants marchands, clé/API token, secret de signature webhook, URL/API version et environnement fournis officiellement par Orange Money ou son partenaire agréé.
- Parcours : création serveur de transaction → redirection/consignes opérateur → notification serveur authentifiée → vérification transactionnelle → confirmation.
- Tant que le dossier marchand et la documentation/les identifiants officiels ne sont pas validés, l'adaptateur reste désactivé. Aucun endpoint ni format de signature ne doit être deviné.

### Wave
- Identifiant de canal interne : \`wave\`.
- Utiliser exclusivement l'API et le mécanisme webhook correspondant au contrat marchand réellement accordé (direct ou via un agrégateur).
- Même séquence de création, retour navigateur non fiable, vérification serveur et idempotence.
- Ne pas présumer qu'un compte ou contrat Orange Money donne automatiquement accès à Wave.

### MTN Mobile Money
- Identifiant de canal interne : \`mtn_momo\`.
- Utiliser les environnements, identifiants, références et mécanismes de callback de l'offre marchande effectivement accordée.
- Même séquence de création, retour navigateur non fiable, vérification serveur et idempotence.
- Ne pas présumer qu'un contrat Orange Money couvre MTN.

## Contrat interne recommandé

Chaque adaptateur doit implémenter une interface serveur indépendante du fournisseur :

- \`createPayment({ orderId, amountXof, payer, returnUrl })\`
- \`verifyNotification(request)\`
- \`verifyTransaction(providerReference)\`
- \`normalizeStatus(providerPayload)\`

Réponse normalisée minimale :
- \`provider\`
- \`provider_reference\`
- \`merchant_order_id\`
- \`amount_xof\`
- \`currency\` (doit être \`XOF\`)
- \`status\` (\`pending\`, \`succeeded\`, \`failed\`, \`expired\`)
- \`event_id\` ou identifiant de notification unique

Les champs fournis par le navigateur ne peuvent jamais définir l'état final, le montant encaissé ou les droits du candidat.

## Sécurité et règles métier non négociables

- Secrets uniquement dans les secrets Supabase TEST, jamais dans GitHub, HTML, JavaScript public ou réponses API.
- Vérifier la signature avec la méthode exacte de la documentation contractuelle du fournisseur.
- Comparer montant, devise, commande, référence et bénéficiaire marchand aux valeurs stockées côté serveur.
- Utiliser \`payment_idempotency\` et \`payment_callback_events\` pour empêcher les doubles traitements.
- Une notification invalide, rejouée ou incohérente ne confirme jamais un paiement.
- Aucun accès payant sur la seule base d'une redirection réussie, d'une capture d'écran ou d'une réponse front-end.
- Conserver le paiement manuel existant comme parcours de secours : justificatif privé, état \`pending\`, validation par la Direction.
- Respecter les seuils d'accès existants : accès partiel à partir de 10 000 F CFA et complet à 20 000 F CFA, sous réserve des montants et règles propres au dossier.
- Les dossiers historiques et les règles d'inscription existantes ne sont pas modifiés par cette préparation.

## États fonctionnels proposés

\`created\` → \`initiated\` → \`pending\` → \`confirmed\`

Branches terminales possibles : \`failed\`, \`expired\`, \`cancelled\`, \`review_required\`.

Seul le serveur peut faire passer un paiement à \`confirmed\`, après vérification positive. Les états terminaux ne doivent pas être réouverts par un simple callback tardif ; une procédure contrôlée de réconciliation est nécessaire.

## Tests avant activation

1. Tests unitaires des adaptateurs avec charges utiles fictives clairement identifiées comme fixtures, sans créer de candidats ou de paiements dans la base.
2. Tests de signature valide/invalide, mauvais montant, mauvaise devise, mauvaise commande, référence inconnue, callback rejoué et événements reçus dans le désordre.
3. Tests en environnement sandbox officiel du fournisseur, lorsque les accès sont délivrés.
4. Vérification du journal d'événements et de l'absence de double attribution des droits.
5. Test réel autorisé et contrôlé uniquement après contrat, secrets et accord explicite du responsable.
6. Activation en production seulement après validation complète de TEST et des parcours réels.

## Éléments requis pour passer de la préparation à l'intégration active

- Confirmation officielle du prestataire choisi (Orange Money en priorité).
- Documentation technique marchande applicable à la Côte d'Ivoire.
- Identifiants marchands et secrets configurés directement dans Supabase TEST via le canal sécurisé prévu, jamais dans la conversation ni dans GitHub.
- URL de webhook/retour enregistrée et validée selon le contrat.
- Accès sandbox ou procédure de test officielle.
- Validation des résultats de test avant toute activation.

## État actuel observé

La fonction TEST \`submit-manual-payment\` accepte déjà les canaux \`orange_money\`, \`wave\` et \`mtn_momo\`, mais elle enregistre une déclaration manuelle avec justificatif privé et statut \`pending\`. Ce n'est pas un paiement marchand automatique. Cette préparation ne change pas ce comportement et ne déploie aucun nouveau circuit actif.
