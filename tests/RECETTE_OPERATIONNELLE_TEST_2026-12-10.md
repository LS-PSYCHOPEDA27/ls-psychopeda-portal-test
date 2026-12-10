# Recette opérationnelle — LS-PSYCHOPEDA TEST
Date de préparation : 10 décembre 2026
Projet autorisé : efwkgksgpcwjcjbzwtia (LS-PSYCHOPEDA-TEST)
Dépôt : LS-PSYCHOPEDA27/ls-psychopeda-portal-test
Branche : feat/otp-preregistration-guard-test

## 1. Garde-fous
- Ne jamais remplacer le projet TEST par le projet PRODUCTION gsjuduwnqnrpaxrekiwc.
- Ne jamais fusionner les PR #4 ou #5 sans autorisation expresse.
- Ne pas créer de vrais comptes candidats, envoyer de SMS réels ni enregistrer de paiement réel pendant les tests.
- Utiliser uniquement des numéros de test contrôlés par l'équipe, si le fournisseur SMS autorise un mode de test.
- N'exposer aucune clé secrète/service_role dans le navigateur, les logs ou les commits.
- Les cours restent dispensés sur WhatsApp ; ne pas les présenter comme hébergés sur le portail.

## 2. Configuration de build
Adresse dédiée : https://ls-psychopeda27.github.io/ls-psychopeda-portal-test/
Le constructeur accepte cette seule combinaison GitHub Pages (hôte exact + chemin exact) en mode TEST. Les autres chemins github.io restent refusés.
Dans GitHub > Settings > Secrets and variables > Actions, créer le secret SUPABASE_TEST_PUBLISHABLE_KEY avec la clé publishable du projet TEST uniquement.
Le workflow .github/workflows/candidate-test.yml exécute le build aperçu déconnecté et les tests unitaires. Si le secret existe, il vérifie aussi la génération de la configuration TEST. Il ne déploie rien et ne modifie pas main.
Variables TEST fixées dans le workflow : SUPABASE_ENVIRONMENT=test ; SUPABASE_PROJECT_REF=efwkgksgpcwjcjbzwtia ; PUBLIC_SUPABASE_URL=https://efwkgksgpcwjcjbzwtia.supabase.co ; PUBLIC_SITE_URL=https://ls-psychopeda27.github.io/ls-psychopeda-portal-test/.

## 3. Hook Supabase Auth
La fonction SQL public.hook_validate_candidate_preregistration(jsonb) existe dans TEST. EXECUTE est accordé à supabase_auth_admin seulement ; anon et authenticated sont refusés.
Dans Supabase Dashboard > Authentication > Hooks, configurer Before User Created avec la fonction Postgres : pg-functions://postgres/public/hook_validate_candidate_preregistration.
Ne pas choisir un hook HTTP pour cette fonction SQL. L'activation dans le Dashboard n'est pas confirmée par les outils disponibles.
La fonction refuse les comptes non-admin sans téléphone, les numéros ivoiriens invalides et les numéros sans préinscription registration admissible dans candidate_service_requests. L'exception admin ne vaut que pour app_metadata.role=admin, non modifiable par le navigateur.

## 4. Préparation
1. Un responsable autorisé provisionne un compte administrateur TEST par canal sécurisé, jamais par formulaire public.
2. Vérifier que son profil porte role=admin.
3. Utiliser un numéro fictif/contrôlé, jamais celui d'un candidat réel.
4. Créer une préinscription fictive par le formulaire public TEST et vérifier candidate_service_requests.
5. Consigner les identifiants fictifs dans le journal de recette, sans mot de passe ni jeton.
Au dernier contrôle, TEST comptait zéro profil candidat/admin, zéro inscription et zéro paiement. Aucun compte ni dossier fictif n'a été créé.

## 5. Parcours OTP
- Préinscription avec numéro contrôlé valide : ligne enregistrée.
- Demande OTP avec ce numéro : réponse publique générique ; SMS attendu seulement si le dossier est admissible.
- Numéro sans préinscription : même réponse publique générique, aucun SMS envoyé.
- Numéro invalide : rejet.
- Plus de 5 demandes par numéro sur 15 minutes : HTTP 429.
- Plus de 20 demandes par IP Cloudflare sur 15 minutes : HTTP 429.
- Création directe Auth sans téléphone : refus par le hook activé.
- Création directe avec téléphone sans préinscription : refus par le hook.
- Après OTP confirmé : profil candidate et inscription pending.
- Compte candidat existant : OTP de connexion sans création d'une deuxième inscription.
Ne pas lancer le test d'envoi SMS avant vérification du fournisseur et de son mode de test.

## 6. Les 11 Edge Functions actives
- submit-service-request
- activate-candidate-account
- candidate-list-service-requests
- submit-manual-payment
- admin-list-payments
- admin-list-service-requests
- admin-verify-payment
- admin-list-inscriptions
- admin-update-inscription
- request-candidate-otp
- candidate-portal-api
Les deux dernières sont déployées mais aucune invocation métier de bout en bout n'est encore attestée.

## 7. Les 26 opérations Netlify restantes dans le portail
- Auscultation : submit-diagnostic, admin-list-diagnostic-requests, admin-update-diagnostic-request.
- Demandes de services : admin-update-service-request.
- Exercices : admin-list-daily-exercises, admin-upsert-daily-exercise.
- Cours et leçons : admin-list-courses, admin-upsert-course, admin-upsert-lesson.
- Annonces : admin-list-announcements, admin-upsert-announcement.
- Premium : admin-list-premium-options, admin-grant-premium-access.
- Réexamens de paiement : admin-list-payment-adjustments, admin-update-payment-adjustment.
- Devoirs : admin-list-homework, admin-return-homework, admin-upsert-homework.
- Vidéos : admin-list-videos, admin-upsert-video.
- Moteur d'urgence : admin-list-urgent-engine, admin-review-urgent-engine-reservation, admin-upsert-urgent-engine-campaign.
- Tableau de bord : admin-dashboard-metrics.
- Assistance : admin-list-support-tickets, admin-update-support-ticket.
Toutes les fonctions existantes utilisent authenticateAdmin ou un contrôle équivalent. Les migrations doivent préserver JWT, role=admin, transitions de statut, RPC transactionnelles et journaux d'audit. Ne pas remplacer les RPC par des écritures REST simplifiées.

## 8. Contrôles de sécurité relevés
Supabase TEST signale 8 tables RLS activées sans politique : private.daily_exercise_attempt_events, private.daily_exercise_submissions, private.daily_exercise_visitor_quota, public.daily_exercises, public.payment_adjustment_requests, public.prospect_attribution_events, public.urgent_engine_campaigns, public.urgent_engine_reservations.
RLS sans politique bloque les accès clients directs ; cela peut être volontaire pour les tables exclusivement serveur. Vérifier que les interfaces clientes ne les interrogent pas directement. Ne pas ajouter de politique permissive pour faire disparaître l'alerte.

## 9. Recette paiement et accès
1. Approuver l'inscription et configurer les frais.
2. Vérifier que l'approbation seule ne déverrouille aucun contenu payant.
3. Téléverser une preuve fictive dans payment-proofs : propriétaire UUID, limite 5 Mo, PDF/JPEG/PNG.
4. Soumettre un paiement fictif : pending, référence unique, aucun accès automatique.
5. Tester référence dupliquée, montant incorrect, mauvais dossier et utilisateur différent.
6. Administrateur confirme ou rejette avec motif ; vérifier audit et refus d'une seconde décision contradictoire.
7. Vérifier accès partiel après 10 000 F CFA confirmés et accès complet après 20 000 F CFA confirmés, uniquement après approbation.
8. Vérifier mode veille : aucun téléchargement protégé.
9. Tester session expirée, rôle non admin, origine CORS interdite et accès croisé entre candidats.

## 10. État de recette — ne cocher qu'avec preuve
- [ ] Hook Auth activé dans le Dashboard.
- [ ] Secret publishable TEST configuré dans GitHub Actions.
- [ ] Build aperçu réussi.
- [ ] Build config TEST réussi.
- [ ] Compte admin TEST provisionné par canal sécurisé.
- [ ] Préinscription fictive enregistrée.
- [ ] OTP reçu et confirmé en environnement de test.
- [ ] Profil candidat et inscription pending créés.
- [ ] Tests négatifs OTP réussis.
- [ ] Tests paiement et accès réussis.
- [ ] 26 opérations restantes migrées et testées.
- [ ] Production inchangée.
Aucun test métier n'est marqué réussi à la date de ce document.