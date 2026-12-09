# LS-PSYCHOPEDA 2027 — Registre maître des compléments et ordre de finalisation

Date de consolidation : 9 décembre 2026  
Statut : exécution en cours. Les compléments prioritaires disposent maintenant de schémas TEST et de parcours logiciels locaux ; plusieurs dépendances et homologations réelles restent ouvertes. Voir `docs/ETAT_EXECUTION_PLAN_MAITRE_2026-12-09.md`.  
Périmètre : nouvelle vitrine en préparation uniquement. La vitrine publiée de représentation est hors périmètre.

## 1. Règle de lecture et de gouvernance

Ce document rassemble les exigences déjà validées, les oublis relevés pendant l'audit et l'ordre de traitement avant déploiement. Il ne transforme pas une exigence en fonctionnalité existante.

États à employer partout :
- **EXISTANT / TESTS LOCAUX** : présent dans la copie locale et couvert par des tests automatisés.
- **TESTÉ EN LABORATOIRE** : vérifié dans Supabase TEST, généralement avec des données synthétiques.
- **À DÉVELOPPER** : fonction absente ou insuffisamment démontrée dans la copie locale.
- **À CONFIGURER** : dépendance externe ou paramètre non encore configuré.
- **À HOMOLOGUER** : présent en code, mais parcours réel non testé de bout en bout.
- **DÉCISION DIRECTION** : règle métier qui ne doit pas être inventée par l'équipe technique.

Verrous : aucune modification de Supabase PRODUCTION, Netlify, données réelles, domaine public ou publication sans autorisation spécifique. Aucun secret dans le chat. Aucun paiement réel pour les essais. Préserver les sept préinscriptions historiques de production. Ne pas créer de branche payante ni engager de dépense sans validation.

## 2. Socle existant à conserver — ne pas recommencer

| Domaine | État connu | Action restante |
|---|---|---|
| Vitrine / espace candidat | Interfaces locales préparées | Recette navigateur mobile et ordinateur |
| Fonctions serveur | 49 fonctions Netlify locales | Vérifier chaque endpoint sur site de recette |
| Paiement manuel | Flux, preuve, validation/rejet et journal préparés | Essai Storage et parcours complet |
| Inscriptions | Demande préalable, activation contrôlée et approbation préparées | SMS/Auth réel et E2E |
| Droits par formation | Règles et tests préparés | Vérifier toutes les offres et montants |
| Services | Auscultation, PLAN-CADENAS, Moteur d'urgence, Premium préparés | Livrables et clôture métier à définir/tester |
| Cours / leçons | Gestion admin préparée | Contenus réels, rattachement formation et recette |
| Annonces | Publication et lecture préparées | Sources, catégories, affichage et recette |
| Documents | Bibliothèque privée préparée | Upload, URL signée, téléchargement et veille |
| Exercices quotidiens | Moteur serveur, quota de deux essais, correction différée | QCM à valider et SMS à homologuer |
| Supabase TEST | 33 migrations enregistrées ; 21 fichiers SQL locaux appliqués ; nouveaux schémas et RPC présents | Recette intégrée navigateur |
| Contrôles locaux | `npm run check` et `npm test` (112/112) réussis ; build à rejouer après ce lot | Rejouer après chaque changement |

Ne pas confondre les tests locaux/SQL transactionnels avec une recette réelle Auth, SMS, Storage, paiement ou navigateur.


## 2 bis. Journal d'exécution du 9 décembre 2026

Le premier lot d'exécution du plan maître est décrit précisément dans `docs/ETAT_EXECUTION_PLAN_MAITRE_2026-12-09.md`. Les éléments suivants ont été ajoutés à la copie locale et raccordés au projet Supabase TEST : provenance/UTM, tickets d'assistance, catalogue vidéo, devoirs et retours pédagogiques, gestion de campagnes Moteur d'urgence avec réservation atomique, clôture des services après remise d'un livrable, demandes de réexamen de paiements sans remboursement automatique, et indicateurs de pilotage. Trois brouillons juridiques, un runbook de continuité et une checklist mobile/accessibilité ont également été préparés.

**Limites à retenir :** aucun de ces parcours n'a encore été homologué sur un site Netlify connecté avec de vrais comptes de recette. Aucune vidéo n'est publiée ; le fournisseur reste `unconfigured`. Les devoirs ne disposent pas de barème imposé et les remises sont textuelles uniquement. Le Moteur d'urgence est inactif par défaut et les critères d'éligibilité restent manuels. Les ajustements de paiement sont des demandes et des traces de traitement manuel, pas des remboursements automatiques. Les statistiques sont limitées à 5 000 lignes par table.

## 3. Éléments oubliés ou insuffisamment couverts à intégrer au périmètre

### 3.1 Vidéothèque pédagogique — STRUCTURE ET INTERFACES LOCALES / À CONFIGURER / HOMOLOGUER

- Lecture vidéo intégrée au portail, sans imposer le téléchargement.
- Classement par parcours : CAFOP, concours directs, concours professionnels.
- Classement par matière : Logique, SGFP, Psychopédagogie et autres spécialités effectivement ouvertes.
- Types : cours, corrections, méthodologie, évaluations et rattrapages.
- Publication, dépublication, ordre, description, vignette et rattachement à la formation depuis l'administration.
- Vidéos gratuites clairement identifiées ; contenus complets réservés selon les droits acquis.
- Choisir un hébergeur adapté, contrôler coûts, bande passante, confidentialité et URLs de lecture.
- Ne pas promettre une protection absolue contre la copie d'écran ou l'enregistrement ; limiter le partage des liens et privilégier des URLs temporaires si le fournisseur le permet.
- Critères d'acceptation : une vidéo gratuite lisible sans compte ; une vidéo payante refusée à un candidat non autorisé ; lecture autorisée après droit acquis ; mode veille appliqué ; lecture correcte sur Android et connexion faible.

### 3.2 Provenance des prospects et conversions — CODE ET SCHÉMA TEST / À HOMOLOGUER

- Sources : FACEBOOK, YOUTUBE, WHATSAPP, SMS, EMAIL, SITE WEB, PARRAINAGE, AUTRE et NON IDENTIFIÉ.
- Capturer UTM/codes de campagne lorsque disponibles ; conserver première source et dernière source sans écraser l'historique.
- Si la source n'est pas détectable, demander « Comment avez-vous connu LS-PSYCHOPEDA ? » et proposer « Autre » avec précision.
- Ne jamais inférer automatiquement la provenance d'un transfert WhatsApp ou d'une visite directe sans trace exploitable.
- Rattacher la provenance aux demandes d'inscription et d'Auscultation.
- Administration : filtre et export par source/campagne/période ; conversions contacts → dossiers → inscriptions validées → paiements confirmés.
- Critères : campagne balisée attribuée correctement ; source déclarée stockée ; source inconnue explicitement marquée ; tableau de bord ne présente que des données enregistrées.

### 3.3 Assistance et gestion des incidents — CODE, INTERFACES ET SCHÉMA TEST / À HOMOLOGUER

- Distinguer le lien WhatsApp public de l'assistance authentifiée interne.
- Prévoir un ticket d'assistance : référence, candidat, catégorie, priorité, description, pièces jointes privées, statut, agent affecté, réponse et historique.
- Catégories : compte/OTP, inscription, paiement, accès/cours, document, service complémentaire, problème technique.
- Statuts minimaux : reçu, en cours, réponse attendue du candidat, résolu, clôturé.
- Journaliser les actions ; ne jamais exposer les pièces jointes à d'autres candidats.
- Critères : un candidat voit uniquement ses tickets ; l'agent ne voit que les tickets autorisés ; chaque changement est historisé.

### 3.4 Paiements, remboursements et rapprochement — DEMANDES DE RÉEXAMEN RÉALISÉES / POLITIQUE À DÉCIDER

- Distinguer inscription, scolarité et paiements de services complémentaires.
- Ajouter une procédure de traitement pour paiement doublé, erreur de montant, annulation, remboursement, contestation et transaction opérateur tardive.
- Aucun statut confirmé sans validation administrative ou confirmation fournisseur authentifiée.
- Un remboursement/une annulation doit produire une écriture d'historique et déclencher le recalcul des droits selon une règle validée ; ne pas effacer le paiement initial.
- Rapprochement quotidien : référence interne, référence opérateur, montant, date, candidat, service, statut et agent.
- Critères : idempotence, anti-rejeu, doublons bloqués, paiements en attente exclus des soldes et journal immuable côté candidat.
- Décision Direction requise : délais, preuves, motifs, autorité de validation et politique d'accès après remboursement/contestation.

### 3.5 Moteur d'urgence — CAMPAGNES ET RPC ATOMIQUE RÉALISÉS / RÈGLES À DÉCIDER

- Compteur centralisé des 15 places gratuites, réservation atomique, expiration d'une réservation non finalisée et prévention des doubles attributions.
- Définir la date de début/fin de l'offre, l'éligibilité, l'ordre d'arrivée, les justificatifs éventuels et la règle en cas d'annulation.
- Délivrable et délai de traitement à définir.
- Afficher « places disponibles » uniquement depuis le compteur réel ; ne jamais figer « 15 places restantes » dans le HTML.
- Critères : deux demandes simultanées ne peuvent pas obtenir la dernière place ; historique de réservation et d'attribution ; message exact en cas d'épuisement.

### 3.6 PLAN-CADENAS, Auscultation et Premium — SUIVI DE REMISE RÉALISÉ / LIVRABLES À DÉFINIR ET HOMOLOGUER

- Pour chaque service : description, public cible, tarif validé, informations collectées, étapes de traitement, responsable, délai indicatif, livrable, canal de remise, statut et preuve de clôture.
- PLAN-CADENAS : définir précisément le plan remis, son format et sa méthode de remise sécurisée.
- Auscultation : définir la grille/les données nécessaires, la confidentialité, le délai et la remise du diagnostic personnalisé.
- Guides Premium/Coffre-fort : catalogue, version du document, droit par achat, durée d'accès, révocation, URL signée et journal de téléchargement.
- Critères : paiement confirmé ne signifie pas livrable remis ; la demande ne passe à « terminée » qu'après enregistrement de la remise.

### 3.7 Évaluations, devoirs et progression — BASE LOGICIELLE RÉALISÉE / À HOMOLOGUER

- Distinguer exercices quotidiens gratuits, tests de positionnement, devoirs de cours, évaluations et examens blancs.
- Prévoir dépôt de devoirs, échéance, accusé de réception, correction, note/commentaire, date de retour et suivi de progression si ce module est retenu dans le périmètre de lancement.
- Règle déjà définie pour les exercices publics : deux essais gratuits globaux par téléphone vérifié ; correction différée côté serveur. Ne pas confondre cette limite avec les tests complets du cahier des charges.
- QCM de départ : relecture pédagogique, vérification de la réponse et de l'explication avant publication.
- Décision Direction requise : reprise après interruption, expiration d'une tentative, barème, visibilité des notes et durée de correction.

### 3.8 Annonces et actualités vérifiées — À COMPLÉTER / HOMOLOGUER

- Catégories : CAFOP, concours directs, concours professionnels, actualités LS-PSYCHOPEDA, inscriptions/paiements et alertes urgentes.
- Chaque annonce : source, date de vérification, date de publication, statut confirmé/en attente, liens, pièces jointes, catégorie, épinglage et archivage.
- Sources institutionnelles prioritaires pour les concours : Fonction publique, DECO, ministères et organismes compétents.
- Prévoir un lien vers la chaîne WhatsApp officielle ; les notifications automatiques WhatsApp/SMS/e-mail restent non disponibles tant qu'elles ne sont pas homologuées.

### 3.9 Cadre légal, confidentialité et consentement — BROUILLONS PRÉPARÉS / VALIDATION JURIDIQUE

- Mentions légales et identification de l'éditeur/responsable.
- Conditions générales d'utilisation et de vente des formations/services.
- Politique de confidentialité : finalités, données collectées, base/justification du traitement, destinataires, durée, droits des personnes et contact.
- Information/consentement adapté pour SMS, communications pédagogiques et marketing ; désinscription des communications non essentielles.
- Politique de cookies/traceurs si des traceurs non essentiels sont utilisés.
- Règles spécifiques pour pièces d'identité, preuves de paiement, téléphones, vidéos et données des mineurs le cas échéant.
- Validation par la Direction et, si nécessaire, conseil compétent avant publication ; ne pas inventer des garanties juridiques.

### 3.10 Sauvegarde, restauration et continuité — RUNBOOK PRÉPARÉ / TEST À EXÉCUTER

- Définir fréquence, rétention, chiffrement, responsable et emplacement des sauvegardes.
- Vérifier la restauration sur environnement de test ; une sauvegarde non restaurée n'est pas une preuve de récupérabilité.
- Définir RPO/RTO réalistes, procédure incident, contact fournisseur et plan de retour arrière Netlify.
- Sauvegarder code, migrations, configurations non secrètes et inventaire des variables ; conserver les secrets uniquement dans le gestionnaire sécurisé.

### 3.11 Qualité, accessibilité et performance mobile — CHECKLIST PRÉPARÉE / À HOMOLOGUER

- Recette Android petit écran, navigation clavier, contrastes, labels, erreurs de formulaire, états de chargement et confirmations accessibles.
- Tester réseau lent, perte de connexion, double clic, rafraîchissement, session expirée et reprise.
- Optimiser images, scripts, vidéos, poids des pages et consommation de données.
- Vérifier liens, numéros WhatsApp, tarifs, mentions « gratuit » et absence de tarifs contradictoires.
- Prévoir page d'indisponibilité et messages compréhensibles sans exposer les erreurs techniques.

### 3.12 Pilotage et statistiques — ENDPOINT ET TABLEAU ADMIN RÉALISÉS / À ÉTENDRE ET HOMOLOGUER

- Indicateurs calculés uniquement à partir des données réelles : demandes, inscriptions validées, comptes actifs, paiements en attente/confirmés/rejetés, soldes, accès suspendus, services à traiter et progression pédagogique.
- Filtres par période, formation, concours, service, statut et provenance.
- Export contrôlé et journalisé ; limiter les données personnelles dans les exports.
- Distinguer statistiques d'activité pédagogique WhatsApp et activités enregistrées sur le portail.

## 4. Arbitrages Direction à obtenir avant codage des modules concernés

1. Matrice des rôles : administrateur principal, agent financier, gestionnaire pédagogique, support et éventuels intervenants externes ; droits précis de lecture/écriture/validation.
2. Scolarité partielle : appliquer les seuils de 10 000/20 000 F CFA uniquement aux offres de 20 000 F CFA ; définir l'accès pour les offres à 5 000, 7 000, 12 000, 15 000 ou 25 000 F CFA, et toute formule modifiée. Ne pas généraliser les seuils sans décision.
3. Paiements remboursés, annulés, contestés ou doublés : procédure, autorité, délais et conséquences sur les droits.
4. Moteur d'urgence : éligibilité, période, compteur, réservation et délivrable des 15 places gratuites.
5. PLAN-CADENAS : contenu exact du livrable et délai.
6. Auscultation : délai, grille, contenu et mode de remise du diagnostic.
7. Vidéothèque : fournisseur/hébergement, limites de coûts, contenus gratuits et payants.
8. Assistance : responsable, horaires, délai de réponse et escalade.
9. Devoirs/évaluations : reprise, échéances, barème, publication des notes et délai de correction.
10. Conservation : durées de conservation des dossiers, preuves, journaux et pièces jointes.
11. LSP27 : moment exact d'attribution, procédure de correction et non-réutilisation.
12. Délai de correction des exercices : valeur de 180 minutes présente comme proposition technique, à confirmer pédagogiquement.

## 5. Ordre impératif de finalisation avant déploiement

### Phase 0 — Geler et protéger la référence — TERMINÉE
- Conserver la copie de travail et son manifeste ; ne pas écraser l'archive initiale.
- Vérifier la cohérence des documents d'état et de la liste des fonctions/migrations.
- Confirmer que seule la nouvelle vitrine en préparation est dans le périmètre.
- Aucun changement externe à cette phase.

**Sortie :** inventaire, sauvegarde locale et manifeste vérifiés ; phase 0 terminée.

### Phase 1 — Fermer les décisions métier bloquantes — PARTIELLE
- Tarifs et seuils par offre/formation.
- Rôles et droits administratifs.
- Remboursements/annulations/contestations.
- Livrables et délais des services.
- Moteur d'urgence et règles des 15 places.
- Confidentialité, conservation et identifiant LSP27.

**Sortie :** décisions consignées ; aucun comportement inventé dans le code.

### Phase 2 — Compléter le périmètre fonctionnel local — LOT LOGICIEL INITIAL RÉALISÉ, HOMOLOGATION EN ATTENTE
Ordre recommandé :
1. Corriger les règles communes d'identité, inscription, paiements et droits si les arbitrages le nécessitent.
2. Achever les services complémentaires et leurs délivrables.
3. Ajouter provenance des prospects et reporting de conversion.
4. Ajouter vidéothèque et gestion des médias.
5. Ajouter devoirs/évaluations/progression si confirmés au lancement.
6. Ajouter assistance/tickets et incidents.
7. Ajouter cadre légal, confidentialité, consentement et gestion des préférences.
8. Compléter les statistiques, exports, sauvegarde et continuité.

**Sortie :** modules développés, documentés et couverts par tests unitaires/contrats.

### Phase 3 — Audit technique comparatif et sécurité — AUDIT LECTURE SEULE APPROFONDI, RISQUES CRITIQUES À CORRIGER AVANT RECETTE
- Comparer TEST et PRODUCTION : migrations, schémas, contraintes, fonctions, triggers, grants, RLS, Storage et Auth.
- Examiner les deux fonctions SECURITY DEFINER signalées en production ; leurs contrôles internes ont été lus, mais les droits EXECUTE doivent être resserrés après revue des appels.
- Retirer les privilèges TRUNCATE excessifs : en PRODUCTION sur `candidate_pre_registrations` (7 dossiers historiques) et en TEST sur plusieurs tables métier. RLS ne protège pas contre TRUNCATE.
- Corriger les ACL par défaut trop permissives de `postgres` et `supabase_admin` sur tables, fonctions et séquences après établissement d’une matrice de grants minimaux.
- Examiner les politiques permissives multiples, sans les fusionner aveuglément.
- Index unique redondant `premium_access` supprimé sur TEST ; analyser séparément les trois avertissements de policies SELECT multiples avant toute consolidation.
- La protection contre mots de passe compromis est désactivée en PRODUCTION ; activer après vérification de l’impact Auth et autorisation.
- Vérifier secrets, CORS, rate limits, logs, OTP 10 minutes, CAPTCHA et droits des buckets.
- Constater les écarts majeurs de schéma et de Storage ; ne pas appliquer en bloc les migrations TEST.
- Préparer le correctif PRODUCTION mode veille sans l'appliquer avant autorisation.

**Sortie :** écarts classés dans `docs/PRODUCTION_SCHEMA_DRIFT_AND_RECONCILIATION_2026-12-09.md` et `docs/AUDIT_LECTURE_SEULE_SECURITE_2026-12-09_COMPLEMENT.md` ; scripts de remédiation locale préparés sans application. La revue finale et les migrations de compatibilité restent à valider. Phase non homologuée tant que les privilèges TRUNCATE/ACL par défaut et le verrou mode veille ne sont pas traités.

### Phase 4 — Configuration d'un environnement Netlify de recette isolé — CONNEXION CONFIRMÉE / CONFIGURATION À FAIRE
- Connexion au compte Netlify vérifiée le 9 décembre 2026 à 12:26 UTC via TinyFish.
- Inspection du compte en lecture seule : 5 projets existants, dont `ls-psychopeda-portal` réservé à la vitrine publiée (hors périmètre d’audit et de modification).
- Créer un site de recette distinct, au nom explicite `ls-psychopeda-test` ou équivalent, sans toucher aux 5 sites existants.
- Site/preview distinct du domaine public ; aucun déploiement de production.
- Variables serveur TEST seulement ; clés secrètes jamais exposées au navigateur.
- Client navigateur relié au projet TEST exact ; hostname de recette.
- `PAYMENT_MODE=mock` ; aucun paiement réel.
- SMS de test, comptes de test séparés candidat/admin et origines autorisées.

**Sortie :** connexion Netlify confirmée ; création/configuration du site TEST, variables serveur et premier déploiement de recette encore à faire. Aucune mise en ligne n’a eu lieu.

### Phase 5 — Recette intégrée de bout en bout
- Inscription préalable → OTP → activation → approbation → compte.
- Paiement manuel → justificatif privé → contrôle admin → décision → recalcul des droits.
- Tests de chaque formation et de chaque formule tarifaire.
- Services → paiement → traitement → délivrable → clôture.
- Cours, vidéos, devoirs, corrections, annonces, documents et droits.
- Mode veille : blocage cours/téléchargements même via ancienne URL signée.
- Exercices : OTP, deux tentatives globales, troisième refus, correction différée.
- Provenance, statistiques, exports, tickets et notifications si inclus.
- Tests négatifs : candidat A ne lit pas B ; candidat ne devient pas admin ; paiement en attente ne débloque rien ; doublons et rejeu bloqués.

**Sortie :** procès-verbal de recette avec preuves, anomalies et corrections.

### Phase 6 — Préparation PRODUCTION
- Sauvegarde et test de restauration ; plan de rollback.
- Comparaison finale des migrations et préparation d'un lot minimal, ordonné et relu.
- Préparer les variables de production sans les exposer ; vérifier les clés et origines.
- Vérifier le domaine, HTTPS, emails/SMS, pages légales, tarifs, contenus et contacts.
- Préserver les sept préinscriptions historiques et les dossiers existants.

**Sortie :** dossier de release prêt, sans déploiement effectué.

### Phase 7 — Autorisation et déploiement contrôlé
- Présenter à la Direction le périmètre, les changements, les risques, les sauvegardes et le rollback.
- Obtenir autorisation explicite de migration PRODUCTION puis autorisation distincte de publication Netlify.
- Exécuter un déploiement progressif ; vérifier les parcours essentiels immédiatement.
- Ne pas activer les paiements automatiques tant que les fournisseurs et callbacks ne sont pas homologués.

**Sortie :** déploiement approuvé et contrôlé.

### Phase 8 — Surveillance après ouverture
- Suivre erreurs, disponibilité, SMS, paiements, demandes, accès et incidents.
- Contrôler quotidiennement les rapprochements de paiement et les demandes de services.
- Vérifier les sauvegardes et la restauration périodiquement.
- Distinguer dans les rapports les cours WhatsApp et les activités effectivement enregistrées sur le portail.

**Sortie :** exploitation suivie, incidents tracés et corrections priorisées.

## 6. Critères de non-déploiement

Le portail ne doit pas être ouvert aux candidats réels si l'un des points suivants est vrai :
- Netlify de recette distinct non créé/configuré ou variables TEST non vérifiées.
- Auth/OTP et création de compte non testés.
- Paiement manuel, validation admin et droits non testés de bout en bout.
- RLS/Storage ou mode veille non vérifiés.
- Alerte de sécurité critique ou fonction SECURITY DEFINER non comprise.
- Tarifs, seuils, rôles ou remboursements ambigus dans les parcours activés.
- Sauvegarde/rollback absents.
- Mentions légales et politique de confidentialité non validées.
- Les boutons Inscription, Auscultation, PLAN-CADENAS et Moteur d'urgence ne donnent pas une confirmation vérifiable.
- Une fonctionnalité ou un paiement est présenté comme disponible alors qu'il n'est pas homologué.

## 7. Tableau de suivi initial

| Priorité | Élément | État initial | Prochaine preuve attendue |
|---|---|---|---|
| P0 | Accès Netlify / site recette | Connexion confirmée ; site TEST à créer | Site séparé, hostname de test, variables TEST et premier déploiement contrôlé |
| P0 | Auth/OTP/activation | À homologuer | Parcours candidat de test complet |
| P0 | Paiement manuel et droits | À homologuer | Preuve privée, validation et droits mis à jour |
| P0 | RLS/Storage/mode veille | Tests laboratoire antérieurs | Tests navigateur négatifs et positifs |
| P0 | Revue sécurité PRODUCTION | Alertes connues | Analyse des fonctions et politiques, plan de correction |
| P1 | Tarifs et seuils par formule | Décision partielle | Matrice Direction signée |
| P1 | Rôles admin et audit | Partiel | Matrice d'accès et tests par rôle |
| P1 | Délivrables services | Incomplet | Fiches de service validées |
| P1 | Moteur d'urgence 15 places | RPC atomique et capacité ≤15 en TEST ; campagne inactive | Décision d’éligibilité et test concurrence |
| P1 | Vidéothèque | Schéma, endpoints et écrans locaux ; fournisseur non configuré | Choix fournisseur et test lecteur/droits |
| P1 | Provenance et conversions | Formulaires, champs et métriques raccordés en TEST | E2E et rapprochement conversion |
| P1 | Remboursements/annulations | Demandes de réexamen et suivi manuel en TEST ; aucun remboursement automatique | Politique Direction et homologation manuelle |
| P1 | Mentions légales/confidentialité | À préparer | Textes validés |
| P2 | Assistance/tickets | Tickets, réponses, file admin et historique locaux/TEST ; pièces jointes manquantes | Test navigateur multi-comptes et pièces jointes privées |
| P2 | Devoirs/évaluations/progression | Création, publication, dépôt texte et retour pédagogique locaux/TEST | Test navigateur et arbitrage barème/fichiers |
| P2 | Sauvegarde/restauration | À homologuer | Restauration réussie sur TEST |
| P2 | Analytics/export | Indicateurs admin raccordés, bornés à 5 000 lignes | Pagination, export et contrôle d’accès |
| P2 | Performance/accessibilité | À homologuer | Recette Android et réseau faible |

## 8. Règle de mise à jour

Après chaque étape, mettre à jour ce registre avec la date, le résultat observé, les preuves, les anomalies et le statut. Ne jamais remplacer « à vérifier » par « terminé » sans preuve. Les documents historiques restent conservés ; ce registre est le document de pilotage maître avant déploiement.
