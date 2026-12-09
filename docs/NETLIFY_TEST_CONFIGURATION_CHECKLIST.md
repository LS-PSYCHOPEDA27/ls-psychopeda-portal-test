# Configuration du site Netlify de recette — LS-PSYCHOPEDA

État : compte Netlify connecté ; aucun site existant modifié ; site de recette non encore créé.

## 1. Site isolé

- Nom proposé : `ls-psychopeda-test` (sous réserve de disponibilité).
- URL attendue : `https://ls-psychopeda-test.netlify.app`.
- Ne pas modifier `ls-psychopeda-portal` ni aucun des quatre autres sites repérés.
- Ne pas rattacher le domaine public de production.
- Build command : `npm run build`.
- Publish directory : `site`.
- Functions directory : `netlify/functions`.
- Node : 20.
- Aucun plan payant, aucune branche payante, aucun achat de crédits sans validation.

## 2. Variables de build (client navigateur)

À saisir dans les variables d'environnement Netlify du site TEST uniquement :

| Variable | Valeur / règle |
|---|---|
| `SUPABASE_ENVIRONMENT` | `test` |
| `SUPABASE_PROJECT_REF` | `efwkgksgpcwjcjbzwtia` |
| `PUBLIC_SITE_URL` | URL exacte du site TEST Netlify |
| `PUBLIC_SUPABASE_URL` | `https://efwkgksgpcwjcjbzwtia.supabase.co` |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clé publishable active du projet TEST, jamais une clé secrète |
| `PUBLIC_PAYMENT_PROOF_BUCKET` | `payment-proofs` |
| `PUBLIC_PREMIUM_DOCUMENTS_BUCKET` | `premium-documents` |
| `ALLOW_PRODUCTION_PUBLIC_CLIENT` | `false` |

Le générateur refusera une URL de site qui ne contient pas `test`, `deploy-preview` ou `localhost`, un mauvais ref projet ou une URL Supabase non correspondante.

## 3. Variables serveur Netlify (secrets)

À configurer exclusivement dans l'espace sécurisé des variables Netlify, jamais dans le HTML, jamais dans `candidate-config.js`, jamais dans le chat :

| Variable | Règle |
|---|---|
| `SUPABASE_URL` | URL exacte du projet TEST |
| `SUPABASE_SECRET_KEY` | Clé secrète serveur du projet TEST ; `SUPABASE_SERVICE_ROLE_KEY` seulement pour compatibilité ancienne |
| `ALLOWED_ORIGINS` | URL exacte du site TEST uniquement |
| `PUBLIC_SITE_URL` | URL exacte du site TEST |
| `PAYMENT_MODE` | `mock` obligatoire en recette |
| `PAYMENT_ACCESS_TOKEN_SECRET` | Secret aléatoire propre au site, 32 caractères minimum |
| `RATE_LIMIT_PEPPER` | Secret aléatoire distinct, 32 caractères minimum |
| `DAILY_EXERCISE_HMAC_SECRET` | Secret aléatoire distinct, 32 caractères minimum |
| `DAILY_EXERCISE_CORRECTION_DELAY_MINUTES` | `180` provisoire, en attente de confirmation pédagogique |

Ne pas définir `MTN_API_*`, `WAVE_API_*` ou des secrets de callback : les paiements automatiques restent désactivés et non homologués.

## 4. Réglages Supabase TEST hors Netlify

- Configurer le fournisseur SMS de test et vérifier l'OTP à 10 minutes.
- Vérifier les limites d'envoi OTP, CAPTCHA/anti-abus et le rôle `exercise_visitor`.
- Créer un compte candidat de test et un compte administrateur de test distincts.
- Tester la confirmation téléphone, l'activation, la connexion, le dépôt Storage et les droits RLS.
- Les trois premiers QCM quotidiens restent en brouillon : aucune publication sans validation pédagogique.

## 5. Ordre de mise en service

1. Créer le site TEST séparé.
2. Définir les variables de build TEST et les variables serveur secrètes.
3. Vérifier les domaines autorisés et `PAYMENT_MODE=mock`.
4. Déployer une première version de recette, pas la production.
5. Effectuer les tests E2E Auth/SMS, demandes, paiements simulés/manuels, Storage, administration et mode veille.
6. Corriger les anomalies puis recommencer les tests.
7. Préparer le dossier de release. La publication PRODUCTION demeure une étape distincte nécessitant validation spécifique.
