# Runbook PRODUCTION — Supabase, Edge Functions et fusion GitHub
**Date : 10 décembre 2026**  
**Dépôt de référence :** `LS-PSYCHOPEDA27/ls-psychopeda-portal-test`  
**Projet Supabase TEST :** `efwkgksgpcwjcjbzwtia`  
**Projet Supabase PRODUCTION :** `gsjuduwnqnrpaxrekiwc`

> Ce document consigne l'état des opérations réalisées et les opérations encore bloquées. Il ne constitue pas une preuve de recette fonctionnelle des endpoints. Ne jamais publier de clé secrète, de clé service-role ou de valeur réelle de secret dans GitHub.

## 1. État PRODUCTION confirmé

### 1.1 Schéma et tables
Les migrations additives suivantes ont été appliquées en PRODUCTION :
- création de `candidate_service_requests`, avec `user_id` nullable, FK vers `auth.users` en `ON DELETE SET NULL`, et politique SELECT propriétaire ;
- couche de compatibilité additive des colonnes, valeurs par défaut, clés étrangères et index manquants sur les tables existantes ;
- création des 13 tables métier manquantes : `payment_idempotency`, `payment_rate_limits`, `payment_callback_events`, `daily_exercises`, `prospect_attribution_events`, `support_tickets`, `support_ticket_messages`, `video_library`, `homework_assignments`, `homework_submissions`, `payment_adjustment_requests`, `urgent_engine_campaigns`, `urgent_engine_reservations`.

RLS a été activé sur les 13 nouvelles tables. Les privilèges client `anon` et `authenticated` ont été retirés sur les tables internes de limitation/idempotence/callback et d'attribution indiquées dans le journal d'exécution. Les dossiers historiques de demandes de service conservent `user_id=NULL` ; aucune association automatique par numéro de téléphone n'est autorisée.

### 1.2 Edge Functions déjà déployées
**34 fonctions distinctes** ont été déployées en PRODUCTION et leur statut de déploiement a été retourné `ACTIVE` :
1. `admin-list-inscriptions`
2. `admin-grant-premium-access`
3. `admin-update-inscription`
4. `admin-list-premium-options`
5. `admin-update-service-request`
6. `admin-list-payment-adjustments`
7. `admin-verify-payment`
8. `admin-list-payments`
9. `request-candidate-otp`
10. `admin-upsert-daily-exercise`
11. `admin-list-courses`
12. `admin-list-daily-exercises`
13. `admin-upsert-video`
14. `admin-list-service-requests`
15. `activate-candidate-account`
16. `candidate-portal-api`
17. `admin-return-homework`
18. `admin-review-urgent-engine-reservation`
19. `admin-dashboard-metrics`
20. `admin-upsert-homework`
21. `admin-update-support-ticket`
22. `admin-update-diagnostic-request`
23. `admin-list-support-tickets`
24. `admin-list-urgent-engine`
25. `admin-upsert-course`
26. `admin-upsert-urgent-engine-campaign`
27. `admin-list-diagnostic-requests`
28. `submit-service-request`
29. `admin-list-homework`
30. `admin-upsert-announcement`
31. `admin-list-videos`
32. `admin-upsert-lesson`
33. `admin-update-payment-adjustment`
34. `admin-list-announcements`

Le statut ACTIVE confirme le déploiement, pas la réussite de tests d'invocation réels. Les fonctions utilisent une authentification Bearer contrôlée dans leur code ; les fonctions administrateur vérifient le rôle `profiles.role = 'admin'`. Le réglage `verify_jwt=false` ne dispense pas de ces contrôles applicatifs.

## 2. Fonction d'administration sécurisée — source de référence

La fonction `admin-list-service-requests` est déjà déployée. Son code source de référence est reproduit ci-dessous pour traçabilité :

```typescript
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE=Deno.env.get("SUPABASE_URL")??"";
function serverKey():string{
 const raw=Deno.env.get("SUPABASE_SECRET_KEYS");
 if(raw){try{const p=JSON.parse(raw);const v=p.default??Object.values(p)[0];if(typeof v==="string"&&v.length>20)return v}catch{}}
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(legacy)return legacy;
 throw new Error("SERVER_KEY_UNAVAILABLE")
}
const KEY=serverKey();const ORIGINS=new Set(["https://ls-psychopeda27.github.io","http://localhost:4173","http://127.0.0.1:4173"]);
function h(o:string){return {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":o,"Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type, apikey, Authorization","Vary":"Origin"}}
function out(s:number,b:Record<string,unknown>,headers:HeadersInit){return new Response(JSON.stringify(b),{status:s,headers})}
async function db(path:string){const headers:Record<string,string>={apikey:KEY,"Content-Type":"application/json"};if(!KEY.startsWith("sb_secret_"))headers.Authorization=`Bearer ${KEY}`;return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{headers})}
async function auth(token:string){const r=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:KEY,Authorization:`Bearer ${token}`}});return r.ok?await r.json():null}
async function isAdmin(userId:string){const r=await db(`profiles?id=eq.${encodeURIComponent(userId)}&select=role&limit=1`);if(!r.ok)throw new Error("ROLE_LOOKUP_FAILED");return (await r.json())[0]?.role==="admin"}
Deno.serve(async(req)=>{const origin=req.headers.get("origin")??"";if(!ORIGINS.has(origin))return new Response("Origine non autorisée.",{status:403});const headers=h(origin);if(req.method==="OPTIONS")return new Response(null,{status:204,headers});if(req.method!=="GET")return out(405,{ok:false,error:"Méthode non autorisée."},headers);
try{const token=(req.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return out(401,{ok:false,error:"Session administrateur requise."},headers);const user=await auth(token);if(!user?.id)return out(401,{ok:false,error:"Session invalide."},headers);if(!await isAdmin(user.id))return out(403,{ok:false,error:"Droits administrateur requis."},headers);const r=await db("candidate_service_requests?select=id,reference,service_type,full_name,phone,email,pathway,target_exam,expected_amount,details,request_status,payment_status,lead_source_first,lead_source_last,utm_source,utm_medium,utm_campaign,campaign_code,deliverable_status,deliverable_note,delivered_at,created_at&order=created_at.desc&limit=100");if(!r.ok)throw new Error("SERVICE_REQUEST_LIST_FAILED");return out(200,{ok:true,requests:await r.json()},headers)}catch(e){console.error("admin-list-service-requests",e instanceof Error?e.message:"UNKNOWN");return out(503,{ok:false,error:"Demandes de service indisponibles."},headers)}})
```

Commande de redéploiement si nécessaire :
```bash
supabase link --project-ref gsjuduwnqnrpaxrekiwc
supabase functions deploy admin-list-service-requests --project-ref gsjuduwnqnrpaxrekiwc
```

## 3. Edge Functions restantes à déployer

### 3.1 Sept fonctions bloquées par les secrets applicatifs
- `daily-exercise-list` — `DAILY_EXERCISE_HMAC_SECRET`
- `daily-exercise-correction` — `DAILY_EXERCISE_HMAC_SECRET`
- `daily-exercise-quota` — `DAILY_EXERCISE_HMAC_SECRET`
- `daily-exercise-request-otp` — `DAILY_EXERCISE_HMAC_SECRET`, `RATE_LIMIT_PEPPER`
- `daily-exercise-submit` — `DAILY_EXERCISE_HMAC_SECRET`, `DAILY_EXERCISE_CORRECTION_DELAY_MINUTES`
- `public-list-announcements` — `DAILY_EXERCISE_HMAC_SECRET`
- `submit-diagnostic` — `RATE_LIMIT_PEPPER`

Définir les secrets personnalisés depuis un terminal sécurisé, jamais dans un fichier versionné :
```bash
supabase secrets set \
  DAILY_EXERCISE_HMAC_SECRET="$(openssl rand -hex 32)" \
  RATE_LIMIT_PEPPER="$(openssl rand -hex 32)" \
  DAILY_EXERCISE_CORRECTION_DELAY_MINUTES="10" \
  --project-ref gsjuduwnqnrpaxrekiwc
```
**Attention :** `10` minutes est une valeur proposée à confirmer par la Direction pédagogique avant activation. Ne pas écraser les clés standard du projet avec des valeurs aléatoires.

Après validation des secrets :
```bash
supabase functions deploy daily-exercise-list --project-ref gsjuduwnqnrpaxrekiwc
supabase functions deploy daily-exercise-correction --project-ref gsjuduwnqnrpaxrekiwc
supabase functions deploy daily-exercise-quota --project-ref gsjuduwnqnrpaxrekiwc
supabase functions deploy daily-exercise-request-otp --project-ref gsjuduwnqnrpaxrekiwc
supabase functions deploy daily-exercise-submit --project-ref gsjuduwnqnrpaxrekiwc
supabase functions deploy public-list-announcements --project-ref gsjuduwnqnrpaxrekiwc
supabase functions deploy submit-diagnostic --project-ref gsjuduwnqnrpaxrekiwc
```

### 3.2 Deux fonctions à corriger avant déploiement
- `candidate-list-service-requests`
- `submit-manual-payment`

**Correction obligatoire :** remplacer toute recherche de demande fondée uniquement sur le téléphone par une recherche rattachée à l'identifiant de l'utilisateur authentifié :
```typescript
const user = await authenticatedUserFromBearerToken;
const filter = `user_id=eq.${encodeURIComponent(user.id)}`;
```
Ce fragment indique le principe attendu ; il doit être intégré au code réel avec le mécanisme d'authentification existant. Aucun fallback par téléphone ne doit subsister. Les anciennes demandes anonymes avec `user_id=NULL` restent non listées et non payables jusqu'à une procédure de rattachement sûre et explicitement validée.

Après correction et revue du code :
```bash
supabase functions deploy candidate-list-service-requests --project-ref gsjuduwnqnrpaxrekiwc
supabase functions deploy submit-manual-payment --project-ref gsjuduwnqnrpaxrekiwc
```

## 4. Variables d'environnement à vérifier

Les variables ci-dessous sont les noms rencontrés dans les sources. Vérifier la présence et la cohérence de celles réellement requises par chaque fonction ; ne pas copier leurs valeurs dans GitHub.

### Variables Supabase standard / serveur
- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY` et/ou `SUPABASE_SECRET_KEYS` (selon les fonctions)
- `SUPABASE_SERVICE_ROLE_KEY` (compatibilité des fonctions utilisant l'ancien nom)
- `SUPABASE_PUBLISHABLE_KEY` ou `SUPABASE_ANON_KEY` (clé publique uniquement là où elle est requise)

Les clés secrètes/service-role restent exclusivement côté serveur. Ne jamais les inclure dans le JavaScript navigateur, les variables publiques de build, un commit ou un journal.

### Secrets personnalisés
- `DAILY_EXERCISE_HMAC_SECRET`
- `DAILY_EXERCISE_CORRECTION_DELAY_MINUTES`
- `RATE_LIMIT_PEPPER`

### Contrôles d'environnement du frontend
- Projet TEST attendu : `efwkgksgpcwjcjbzwtia`
- Projet PRODUCTION attendu : `gsjuduwnqnrpaxrekiwc`
- Vérifier qu'aucune URL Supabase TEST n'est embarquée dans un build destiné à PRODUCTION.
- La clé navigateur doit être publishable/anon ; aucune clé service-role ne doit être exposée.

## 5. Ordre exact de fusion des PR GitHub

Les PR ci-dessous sont des PR ouvertes du dépôt TEST, avec dépendances entre branches. Ne pas fusionner la PR redondante #3.

1. **PR #4**
2. **PR #5** (après #4)
3. **PR #6** (après #5)
4. **PR #1**, uniquement après correction de l'URL Supabase TEST codée en dur et validation de la configuration de build PRODUCTION
5. **PR #7** (après #1)

Commandes, à exécuter seulement après revue de chaque diff et confirmation de la cible :
```bash
gh pr merge 4 --merge
gh pr merge 5 --merge
gh pr merge 6 --merge
gh pr merge 1 --merge
gh pr merge 7 --merge
```

**PR #3 : ne pas fusionner** (doublon du changement inclus dans #4). Les PR sont issues du dépôt de test ; leur fusion dans la branche principale de ce dépôt ne vaut pas déploiement en PRODUCTION. Confirmer la branche cible et le processus de release avant toute fusion.

## 6. Contrôles de suivi
```bash
supabase functions list --project-ref gsjuduwnqnrpaxrekiwc
supabase migration list --project-ref gsjuduwnqnrpaxrekiwc
gh pr list --repo LS-PSYCHOPEDA27/ls-psychopeda-portal-test
```

## 7. Limites et garde-fous
- Le déploiement de 34 fonctions est confirmé ; leurs appels réels, parcours candidats, droits administrateur, SMS, paiements et scénarios de bout en bout ne sont pas réputés homologués sur cette seule base.
- Les sept fonctions dépendant de secrets ne sont pas déployées tant que les secrets personnalisés ne sont pas définis et validés.
- Les deux fonctions de demandes/paiements doivent être corrigées pour l'appartenance par UUID avant déploiement.
- Aucun secret réel, jeton, mot de passe, clé privée ou service-role ne doit être ajouté au dépôt.
- Ce runbook est une documentation d'exploitation. Il ne modifie pas le site publié et ne fusionne aucune PR.
