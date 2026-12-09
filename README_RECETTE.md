# LS-PSYCHOPEDA — Guide de recette intégrée

> **Document de pilotage maître :** consulter `docs/MASTER_PLAN_COMPLETUDE_AVANT_DEPLOIEMENT_2026-12-09.md` avant toute recette ou préparation de release. Il intègre les oublis d'audit, les décisions Direction encore requises et l'ordre impératif des phases. Les exigences qui y figurent ne sont pas réputées développées tant qu'elles ne sont pas testées.

## État

La copie locale comprend maintenant les interfaces et fonctions nécessaires pour tester les demandes, l'activation de compte, les paiements manuels, les tableaux de bord, les annonces, les cours/leçons, les documents et les exercices quotidiens.

**112/112 tests locaux réussis. Les 21 migrations SQL locales ont déjà été appliquées (33 migrations au total dans l’historique TEST) et vérifiées sur Supabase TEST le 9 décembre. La recette navigateur réelle reste à exécuter.**

## Préconditions obligatoires

1. Créer une branche ou un site Netlify de recette distinct du site public.
2. Vérifier dans l’historique que les 20 migrations de `docs/migrations-local-only/` sont présentes sur le seul projet Supabase TEST ; ne pas les rejouer. Le journal est `docs/DEPLOIEMENT_MIGRATIONS_TEST_2026-12-09.md`.
3. Configurer les variables serveur Netlify de TEST : `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `ALLOWED_ORIGINS`, `RATE_LIMIT_PEPPER`, `PAYMENT_ACCESS_TOKEN_SECRET`, `DAILY_EXERCISE_HMAC_SECRET`, `DAILY_EXERCISE_CORRECTION_DELAY_MINUTES`.
4. Configurer le client navigateur de recette avec `SUPABASE_ENVIRONMENT=test`, le ref TEST exact, l'URL TEST et une clé publishable TEST.
5. Configurer le fournisseur SMS, le délai OTP de 10 minutes et les contrôles anti-abus/CAPTCHA.
6. Créer ou désigner un compte administrateur de test. Ne jamais demander ni transmettre un mot de passe dans le chat.

## Services complémentaires à vérifier

- PLAN-CADENAS, Moteur d’urgence, Guides Premium et Coffre-fort : vérifier demande, paiement lié, décision administrative et délivrable.
- Moteur d’urgence : vérifier la règle d’éligibilité et le nombre de places avant toute promesse de disponibilité ; le mécanisme de réservation atomique est présent en TEST, mais la campagne reste inactive par défaut et le test concurrent réel est à exécuter.
- Auscultation : vérifier demande authentifiée, paiement, suivi et remise du diagnostic.
- Boutique : vérifier les produits et paiements sur la boutique Chariow externe.

## Scénarios de recette

### A. Demande publique et compte candidat

1. Déposer une demande d'inscription avec nom, téléphone et concours visé.
2. Vérifier la création dans `candidate_service_requests`.
3. Demander le code SMS, vérifier le téléphone et activer le compte candidat.
4. Vérifier la création du profil et de l'inscription en attente.
5. Vérifier le parcours de conversion d'un compte visiteur d'exercices vers un compte candidat.

### B. Paiement manuel

1. L'administrateur fixe la scolarité due et les frais d'inscription de l'inscription.
2. Le candidat déclare les frais d'inscription avec le service_request_id et l'inscription_id.
3. L'administrateur valide ou rejette avec motif obligatoire en cas de rejet.
4. Le candidat dépose ensuite une scolarité rattachée à la même inscription.
5. Vérifier les montants autorisés : première tranche à la moitié du dû ou paiement complet ; après paiement partiel, seul le solde est accepté.
6. Vérifier que 10 000 F sur 20 000 F donnent un accès partiel et 20 000 F un accès complet, après paiement confirmé et inscription approuvée.
7. Vérifier qu'une formation distincte ne reçoit pas les paiements d'une autre inscription.

### C. Administration

1. Consulter et traiter les demandes de service.
2. Approuver/rejeter les inscriptions et fixer les frais.
3. Consulter les paiements et ouvrir les justificatifs.
4. Créer/modifier cours et leçons, avec formation et niveau d'accès.
5. Téléverser un document, le rattacher à un cours et vérifier le téléchargement selon les droits.
6. Créer une annonce et contrôler son affichage public.
7. Relire, publier et dépublier un exercice quotidien.
8. Accorder un accès Premium après paiement confirmé.

### D. Exercices quotidiens

1. Demander un OTP sur un téléphone de test.
2. Vérifier le numéro.
3. Répondre à deux QCM, toutes matières confondues.
4. Vérifier que le compteur serveur indique zéro essai restant.
5. Tenter un troisième envoi : il doit être refusé.
6. Vérifier que la correction est inaccessible avant le délai configuré puis accessible ensuite.
7. Réinitialiser le quota uniquement par une procédure administrative autorisée, jamais en modifiant les cookies du navigateur.

### E. Mode veille et sécurité

1. Passer un candidat en mode veille.
2. Vérifier que l'accès aux cours et aux fichiers est refusé côté RLS/Storage, même avec une ancienne URL signée.
3. Vérifier que les rôles candidat et admin ne peuvent pas être confondus.
4. Vérifier les CORS, rate limits, logs, et l'absence de secrets dans les assets publiés.

## Non inclus dans l'homologation

- Paiements automatiques Wave, MTN MoMo et Orange Money.
- Réconciliation automatique opérateur et callbacks MTN.
- Publication d'exercices sans revue pédagogique.
- Déploiement production.

Ne pas considérer un test unitaire comme une preuve de recette Auth, Storage ou paiement réel.
