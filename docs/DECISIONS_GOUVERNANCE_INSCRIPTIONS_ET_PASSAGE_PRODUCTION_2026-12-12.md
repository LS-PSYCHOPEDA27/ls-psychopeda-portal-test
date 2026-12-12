# Décisions de gouvernance, inscriptions et préparation du passage en production

**Date d'enregistrement : 12 décembre 2026**  
**Environnement concerné : dépôt TEST uniquement**  
**Statut : consignes administratives et feuille de route — aucune ouverture ou modification de PRODUCTION**

## 1. Règle de gouvernance des environnements

- **TEST :** corrections, améliorations et vérifications autorisées dans le périmètre déjà accordé.
- **PRODUCTION :** préparation documentaire et technique uniquement. Aucune modification de Supabase PRODUCTION, aucun déploiement et aucune modification des données existantes sans autorisation explicite distincte.
- **Dépôt officiel `LS-PSYCHOPEDA27/ls-psychopeda-portal` :** aucun transfert de code depuis TEST sans feu vert explicite.
- **PR n°13 :** doit rester ouverte, en brouillon et non fusionnée jusqu'à nouvelle décision explicite.
- **Ouverture commerciale des inscriptions :** les inscriptions se poursuivent ; elles ne sont pas globalement fermées.
- **Ouverture technique en production :** aucun basculement ou déploiement de production ne doit être déduit de la poursuite des inscriptions administratives.

Règle directrice : **« TEST validé d'abord, PRODUCTION ensuite, inscriptions seulement sur votre décision. »** Cette règle concerne le passage technique et l'ouverture officielle sur la plateforme de production. Elle ne suspend pas la poursuite des inscriptions administratives actuellement autorisée.

## 2. Règle administrative de paiement et maintien sur les plateformes

Les inscriptions se poursuivent.

Pour les auditeurs ayant déjà payé les **2 000 F CFA de frais d'inscription** :

- Ils disposent jusqu'au **18 décembre 2026 inclus** pour avancer **10 000 F CFA sur la scolarité**.
- À compter du **19 décembre 2026**, les auditeurs concernés qui n'auront pas effectué cette avance seront retirés des plateformes de formation.
- Avant tout retrait, vérifier l'identité du dossier et les paiements effectivement reçus afin d'éviter une exclusion erronée.
- Cette échéance concerne les auditeurs ayant payé les frais d'inscription de 2 000 F CFA et n'ayant pas encore avancé les 10 000 F CFA demandés.

Cette mesure administrative ne signifie pas que toutes les inscriptions sont fermées le 18 décembre : les inscriptions continuent selon les modalités communiquées par la direction.

## 3. Tarifs de référence CAFOP et INFAS

Pour les parcours CAFOP et INFAS :

- **Scolarité : 20 000 F CFA**
- **Frais d'inscription : 2 000 F CFA**
- Total de référence : **22 000 F CFA**

Ne pas confondre les frais d'inscription et la scolarité. L'avance de 10 000 F CFA mentionnée à la section 2 est une avance sur la scolarité, distincte des 2 000 F CFA déjà payés pour l'inscription.

## 4. Clôture du chantier TEST avant tout transfert

La clôture TEST doit comprendre des preuves vérifiables pour les points suivants :

1. Authentification et demandes fondées sur l'e-mail comme identifiant obligatoire ; téléphone facultatif lorsque le service le permet.
2. Contrôle serveur des deux essais gratuits : premier et deuxième essais acceptés selon les règles, troisième refusé, idempotence et concurrence vérifiées.
3. Notifications e-mail vers les deux destinataires obligatoires :
   - `ls-psychopeda.contact@gmail.com`
   - `agnimeladouaikpajb8@gmail.com`
4. Appel du webhook WhatsApp n8n via `WHATSAPP_WEBHOOK_URL`, isolé de l'envoi e-mail avec `Promise.allSettled`, à implémenter et tester sur TEST avant toute déclaration de disponibilité. Le raccordement n8n n'est pas considéré comme opérationnel tant qu'un test réel ne l'a pas démontré.
5. Vérification des montants CAFOP et INFAS : 20 000 F CFA de scolarité et 2 000 F CFA d'inscription.
6. Revue des contrôles d'accès des Edge Functions administratives et tests négatifs avec un compte candidat.
7. Vérification du workflow GitHub Pages sur le commit final de TEST. Un succès sur un commit antérieur ne valide pas automatiquement les commits ultérieurs.
8. Recette de l'affichage sur ordinateur et téléphone.

Les tâches préparées, exécutées et validées doivent être distinguées dans les rapports.

## 5. Préparation du dépôt officiel et de GitHub Pages

Après validation documentée de TEST et autorisation explicite :

- transférer le code stabilisé vers `LS-PSYCHOPEDA27/ls-psychopeda-portal` ;
- préparer GitHub Pages et un workflow de publication dédié à la branche de production choisie ;
- isoler strictement secrets, variables et paramètres des deux environnements ;
- ne pas transférer de clés ou d'identifiants Supabase TEST dans la configuration PRODUCTION.

Aucun transfert ni déploiement officiel n'est autorisé par le présent document.

## 6. Préparation de Supabase PRODUCTION

À préparer uniquement, sans exécution ni modification :

- vérifier la disponibilité et la configuration de `submit-service-request` ;
- vérifier la table `email_notification_outbox` et le dispatch e-mail ;
- vérifier les règles d'authentification par e-mail ;
- vérifier le contrôle des essais gratuits ;
- vérifier les contrôles d'accès et les secrets nécessaires ;
- maintenir un mode restreint avant l'ouverture technique autorisée.

Toute intervention effective sur Supabase PRODUCTION nécessite une autorisation explicite distincte.

## 7. Ouverture officielle sur la plateforme

Avant une ouverture technique des inscriptions sur la plateforme de production, effectuer les derniers contrôles de la vitrine, de l'espace candidat, des notifications e-mail et du webhook WhatsApp. L'ouverture ne peut être déclenchée qu'après confirmation explicite de la direction.

La poursuite des inscriptions administratives et la fermeture éventuelle des comptes non à jour selon l'échéance du 18 décembre sont des décisions distinctes de l'ouverture technique de la plateforme de production.

## 8. État de référence au moment de la rédaction

Le dernier état de travail communiqué dans le suivi technique est le commit TEST `a8e3312ba815d7f6c24822195997e9a7fd04e88c`. Cet identifiant est un repère historique à re-vérifier avant toute opération Git ultérieure ; il ne constitue pas une preuve de validation fonctionnelle complète.

La PR n°13 doit rester ouverte, brouillon et non fusionnée. Aucun changement de PRODUCTION, transfert vers le dépôt officiel ou ouverture technique des inscriptions n'est autorisé par cette mise à jour documentaire.

---
**Principe de responsabilité : AÏKPA coordonne et documente ; GitHub conserve la traçabilité ; la direction décide des passages en production et de l'ouverture officielle.**
