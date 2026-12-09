> **Mise à jour :** ce document est un instantané historique antérieur au lot de compléments du 9 décembre. Pour l’état courant, les migrations (30 au total), les 49 fonctions et les 108 tests, consulter `docs/ETAT_EXECUTION_PLAN_MAITRE_2026-12-09.md` et `docs/DEPLOIEMENT_MIGRATIONS_TEST_2026-12-09.md`.

# LS-PSYCHOPEDA — Matrice de finalisation des services

Date de contrôle : 9 décembre 2026  
Source : copie locale isolée `2.0.1-test.1` et migrations appliquées au projet Supabase TEST `efwkgksgpcwjcjbzwtia`.

## État vérifié

- `npm run check` : réussi.
- `npm test` : 83 tests réussis, aucun échec.
- `npm run build` : réussi ; configuration navigateur générée en mode `preview` déconnecté par défaut.
- Huit migrations enregistrées et vérifiées sur Supabase TEST.
- Les scénarios SQL transactionnels de droits, paiements, demandes, documents et mode veille ont été testés puis annulés ; aucun dossier synthétique ne reste en base.
- Aucune publication Netlify ni modification de production n'a été effectuée.

## Matrice des services

| Service / module | Fonctionnalités présentes dans le code | Condition restante avant activation publique |
|---|---|---|
| Inscription candidat | Demande publique, vérification SMS, activation contrôlée, dossier en attente, décision admin et frais fixés côté serveur | Fournisseur SMS, compte candidat et admin de recette, essai E2E Auth |
| Paiement manuel | Dépôt de justificatif privé, contrôle du montant et de la référence, file admin, validation/rejet et journal | Test réel d'upload Storage et validation via portail déployé |
| Scolarité | Paiement partiel ou solde selon montant fixé, accès par formation à 10 000 / 20 000 F CFA | Vérifier le parcours complet depuis le navigateur de recette |
| Auscultation | Demande authentifiée, contrôle du téléphone, paiement lié, suivi et note administrative | Essai E2E et validation du délai/traitement métier par la Direction |
| PLAN-CADENAS | Demande publique, rattachement du paiement à la demande, contrôle du téléphone et suivi administratif | Définir le contenu/délivrable et vérifier son envoi au candidat après paiement |
| Moteur d'urgence | Demande publique, prix serveur, paiement lié et suivi administratif | Définir la règle d'éligibilité, le compteur des 15 places et le délivrable ; ne pas annoncer les places sans contrôle réel |
| Guides Premium / Coffre-fort | Paiement déclaré, validation admin, attribution explicite par document et contrôle RLS | Tester le document réel, l'URL signée, les expirations et l'expérience candidat |
| Annonces | Publication, audience, planification/expiration et lecture publique/candidat | Vérifier affichage sur site Netlify et contrôler les premières annonces |
| Cours et leçons | Gestion admin, publication, accès par formation et seuil de paiement | Créer les vrais contenus et réaliser les tests navigateur candidat/admin |
| Exercices quotidiens | OTP visiteur, quota global de deux essais, correction serveur différée, interface admin de publication | Configurer SMS et anti-abus, confirmer le délai pédagogique, relire et publier les QCM |
| Bibliothèque documentaire | Dépôt admin, bucket privé, accès RLS et URLs signées | Essai réel d'upload/téléchargement et vérification mode veille |
| Boutique | Lien externe vers Chariow depuis la vitrine | Vérifier produits, prix, liens et parcours de paiement Chariow ; ce module n'est pas une boutique interne Supabase |

## Limites fonctionnelles à ne pas masquer

1. Les paiements Wave, MTN MoMo et Orange Money ne sont pas des paiements automatiques intégrés. Les choix opérateur du formulaire correspondent à une déclaration manuelle avec justificatif et validation humaine.
2. Le compte candidat neuf est soumis à une demande préalable d'inscription, puis à l'OTP. La création de compte n'est pas un simple accès public sans contrôle.
3. Les exercices quotidiens ne sont pas prêts à être publiés tant que les QCM brouillons n'ont pas été validés pédagogiquement.
4. Le Moteur d'urgence nécessite encore un mécanisme métier de réservation/compteur des 15 places avant de pouvoir garantir la disponibilité affichée.
5. Le paiement d'un service n'est pas à lui seul la preuve que son livrable a été remis : la procédure de traitement et de clôture doit être définie et testée.
6. Les tests automatisés et SQL transactionnels ne remplacent pas la recette réelle sur navigateur avec SMS, fichiers, comptes et administrateur.

## Configuration externe requise pour la recette

- Un site Netlify de recette distinct du site public de production.
- Variables serveur Netlify pointant exclusivement vers Supabase TEST : URL, clé serveur secrète, origines autorisées, secrets anti-abus et mode de paiement simulé.
- Configuration navigateur du projet TEST avec uniquement URL Supabase TEST et clé publishable.
- Fournisseur SMS configuré dans Supabase TEST et durée OTP vérifiée.
- Un compte candidat de test utilisant un numéro contrôlé par le propriétaire et un compte administrateur de test distinct.
- Un domaine de recette explicitement autorisé dans `ALLOWED_ORIGINS`.

## Décision de mise en service

**État : code local validé, base TEST migrée, services préparés mais recette intégrée non terminée.**

Aucun service ne doit être présenté comme opérationnel auprès des candidats réels tant que son parcours n'a pas été testé sur le site de recette. Les paiements automatiques restent désactivés. La production reste intacte jusqu'à une autorisation distincte de déploiement.
