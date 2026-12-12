# Résultat de récupération des Edge Functions — TEST

Date : 12 décembre 2026  
Projet Supabase ciblé : `LS-PSYCHOPEDA-TEST`  
Project ref : `efwkgksgpcwjcjbzwtia`  
Dépôt d'archive : `LS-PSYCHOPEDA27/ls-psychopeda-portal-test`  
Branche : `fix/email-only-service-requests`

## 1. Provenance et périmètre

Le projet a été identifié dans la liste des projets Supabase sous le nom exact `LS-PSYCHOPEDA-TEST`. Le projet PRODUCTION `gsjuduwnqnrpaxrekiwc` n'a pas été interrogé pour récupérer ses fonctions et n'a subi aucune modification.

La liste Supabase TEST retournée comporte 35 Edge Functions actives. Les sources des fonctions prioritaires et des fonctions d'administration ont été récupérées en lecture seule. Aucun déploiement ni changement de fonction ou de base n'a été effectué.

## 2. Archives des sources ajoutées au dépôt TEST

1. `docs/supabase-test-edge-functions-core-sources-2026-12-12.md` — `submit-diagnostic` v5, `daily-exercise-quota` v4, `daily-exercise-submit` v4, `daily-exercise-correction` v4, `submit-service-request` v9, `dispatch-email-notifications` v2.
2. `docs/supabase-test-edge-functions-admin-core-sources-2026-12-12.md` — fonctions de demandes, diagnostics, paiements, inscriptions, indicateurs et routeur candidat.
3. `docs/supabase-test-edge-functions-admin-content-sources-2026-12-12.md` — fonctions de cours, leçons, annonces, devoirs et vidéos.
4. `docs/supabase-test-edge-functions-admin-services-sources-2026-12-12.md` — fonctions Premium, moteur d'urgence, ajustements de paiement, support et exercices.

Les archives contiennent le code source retourné par Supabase, avec version et indicateur `verify_jwt`. Ce sont des copies de référence pour revue et portage, pas des migrations ni des fichiers prêts à déployer sans tests.

## 3. Résultats techniques établis

### Auscultation email-only

- La fonction TEST `submit-diagnostic` v5 vérifie un bearer Supabase en appelant `/auth/v1/user`, exige `email_confirmed_at`, contrôle que le profil a le rôle `candidate` et que l'e-mail du profil correspond à celui du compte.
- Le téléphone est déjà facultatif dans cette fonction : elle accepte l'absence de téléphone et écrit `phone: null`.
- La colonne `public.diagnostic_requests.phone` est nullable dans le schéma TEST.
- Le frontend, lui, rend toujours `diagnosticPhone` obligatoire et transmet cette valeur.

**Conclusion :** la correction frontend peut supprimer le téléphone obligatoire du parcours Auscultation sans changer le contrat backend existant. Le téléphone peut rester une coordonnée facultative si le candidat souhaite le fournir.

### Quota des deux essais

- `daily-exercise-quota` v4 et les fonctions de soumission/correction utilisent l'identité e-mail vérifiée.
- L'identifiant de quota est un HMAC de l'e-mail normalisé, pas le téléphone.
- Le serveur vérifie le rôle du profil et le mode d'accès du candidat.
- `daily-exercise-submit` appelle le RPC `submit_daily_exercise_answer`; la bonne réponse est relue côté serveur depuis l'exercice publié.
- Lecture SQL en lecture seule de `private.consume_daily_exercise_attempt` : verrouillage de la ligne quota `FOR UPDATE`, incrément atomique, refus à partir de deux essais et réponse `quota_exhausted`. L'idempotence par `request_id` évite de compter deux fois la même requête.
- `private.get_daily_exercise_quota` retourne `greatest(0, 2 - attempts_used)`.

**Conclusion :** la règle de deux essais est effectivement imposée côté serveur par les fonctions et RPC TEST consultés. Il reste à effectuer une recette fonctionnelle contrôlée avec un compte candidat TEST pour vérifier le parcours complet et le cas concurrent.

### Demandes publiques, e-mails et n8n

- `submit-service-request` v9 exige un e-mail valide et accepte le téléphone comme facultatif.
- Après insertion, elle crée une entrée dans `email_notification_outbox` destinée à `ls-psychopeda.contact@gmail.com` et `agnimeladouaikpajb8@gmail.com`.
- Elle appelle ensuite `dispatch-email-notifications`.
- `dispatch-email-notifications` v2 vérifie un secret interne partagé, lit la file, envoie via Resend et met à jour les statuts `sent` ou `failed` avec un nombre de tentatives limité.
- La fonction `submit-service-request` v9 ne contient pas `WHATSAPP_WEBHOOK_URL` ni `Promise.allSettled`.

**Conclusion :** la mise en file des deux notifications e-mail et le mécanisme de dispatch existent dans TEST. La livraison effective des e-mails dépend de la configuration Resend et doit être vérifiée par un essai et l'état de l'outbox. Le webhook n8n WhatsApp n'est pas raccordé dans cette version.

### Contrôle administrateur

- Les fonctions récupérées portent `verify_jwt=false) dans leur configuration Supabase ; elles doivent donc contrôler explicitement le bearer et le rôle côté code.
- Les sources administratives échantillonnées (listes de paiements, demandes, inscriptions, indicateurs et exercices) effectuent une vérification de session et du rôle `profiles.role = admin` avant les opérations sensibles.
- Cette vérification doit être contrôlée fonction par fonction pour l'ensemble des endpoints actifs ; le simple masquage de l'onglet dans le frontend ne suffit pas.
- `dispatch-email-notifications` utilise un contrôle interne par secret partagé, et non une session candidat/admin.

**Conclusion :** des protections de rôle existent dans les fonctions administratives récupérées, mais l'homologation de sécurité de chaque endpoint n'est pas déclarée terminée avant une revue exhaustive et des tests négatifs avec un compte candidat.

## 4. Prochaines corrections permises sur TEST

1. Rendre le champ téléphone de l'Auscultation facultatif dans `site/espace-candidat.html`, enlever son préremplissage obligatoire et ne transmettre le téléphone que s'il est renseigné.
2. Mettre à jour les tests frontend pour confirmer que l'Auscultation fonctionne avec un e-mail vérifié et aucun téléphone.
3. Tester le quota avec un compte TEST : premier essai accepté, deuxième accepté, troisième refusé, puis contrôle de la correction différée.
4. Ajouter au handler `submit-service-request` le POST vers `WHATSAPP_WEBHOOK_URL` si configurée, isolé des notifications e-mail avec `Promise.allSettled`; conserver les e-mails indépendants du résultat webhook.
5. Ajouter un suivi administratif de l'outbox et du webhook : état, date, tentatives, erreur sans exposer de secret.
6. Vérifier chaque endpoint admin avec deux sessions TEST : administrateur autorisé et candidat non autorisé.

Aucune de ces corrections n'a été déployée pendant la récupération des sources.

## 5. Gouvernance inchangée

- TEST seulement.
- Aucun changement sur Supabase PRODUCTION ou le dépôt officiel.
- PR n°13 reste ouverte, brouillon et non fusionnée.
- Inscriptions réelles non ouvertes.
- Tarifs CAFOP/INFAS : 20 000 F CFA de scolarité + 2 000 F CFA d'inscription.
