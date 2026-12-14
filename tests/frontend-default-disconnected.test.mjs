import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const portal = readFileSync(new URL('../site/candidate-portal.js', import.meta.url), 'utf8');
const storefront = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const candidatePage = readFileSync(new URL('../site/espace-candidat.html', import.meta.url), 'utf8');
const exercises = readFileSync(new URL('../site/public-exercises.js', import.meta.url), 'utf8');
const builder = readFileSync(new URL('../scripts/candidate-config-builder.mjs', import.meta.url), 'utf8');
const activation = readFileSync(new URL('../netlify/functions/activate-candidate-account.mjs', import.meta.url), 'utf8');

test('candidate portal has no production API URL or publishable key embedded', () => {
  for (const source of [portal, storefront, exercises]) {
    assert.doesNotMatch(source, /https:\/\/gsjuduwnqnrpaxrekiwc\.supabase\.co/i);
    assert.doesNotMatch(source, /sb_publishable_[A-Za-z0-9_-]+/);
  }
});

test('candidate portal requires exact TEST and PRODUCTION project references', () => {
  assert.match(portal, /environment\s*===\s*['"]test['"]/);
  assert.match(portal, /projectRef\s*===\s*['"]efwkgksgpcwjcjbzwtia['"]/);
  assert.match(portal, /environment\s*===\s*['"]production['"]/);
  assert.match(portal, /projectRef\s*===\s*['"]gsjuduwnqnrpaxrekiwc['"]/);
  assert.match(portal, /allowProduction\s*===\s*true/);
  assert.match(exercises, /environment\s*===\s*['"]test['"]/);
  assert.match(exercises, /environment\s*===\s*['"]production['"]/);
  assert.match(builder, /Le mode test est interdit sur un domaine public de production/);
  assert.match(builder, /deux confirmations explicites/);
});


test('public vitrine prioritizes pre-registration and mobile navigation uses a non-submit button', () => {
  assert.match(storefront, /Demande d’inscription/);
  assert.match(storefront, /Déposer ma demande d’inscription/);
  assert.match(storefront, /href="#demande-inscription"/);
  assert.match(storefront, /<button type="button" aria-controls="sidebar"[^>]*id="menuToggle"/);
});


test('public vitrine prioritizes pre-registration and mobile navigation uses a non-submit button', () => {
  assert.match(storefront, /Demande d’inscription/);
  assert.match(storefront, /Déposer ma demande d’inscription/);
  assert.match(storefront, /href="#demande-inscription"/);
  assert.match(storefront, /<button type="button" aria-controls="sidebar"[^>]*id="menuToggle"/);
});


test('public HTML begins with a doctype and contains no internal development banner or duplicate registration link', () => {
  assert.match(storefront, /^<!doctype html>/i);
  assert.doesNotMatch(storefront, /Vitrine de reprise locale préparée|Non déployée\./);
  assert.equal((storefront.match(/href="#demande-inscription"/g) || []).length, 4);
  assert.match(storefront, /data-select-service="plan_cadenas"/);
  assert.match(storefront, /data-select-service="moteur_urgence"/);
});

test('candidate account authentication is email-only and uses confirmation links', () => {
  assert.match(portal, /client\.auth\.signUp\(\{\s*email,/);
  assert.match(portal, /emailRedirectTo:\s*window\.location\.origin\s*\+\s*window\.location\.pathname/);
  assert.match(portal, /client\.auth\.signInWithPassword\(\{\s*email,/);
  assert.match(portal, /client\.auth\.resend\(\{\s*type:\s*['"]signup['"]/);
  assert.doesNotMatch(portal, /signInWithOtp|verifyOtp|pendingSignupPhone|signupPhone|loginPhone|type:\s*['"]sms['"]/);
  assert.match(portal, /functions\/v1\/activate-candidate-account/);
  assert.match(candidatePage, /id="loginEmail"/);
  assert.match(candidatePage, /id="signupEmail"/);
  assert.doesNotMatch(candidatePage, /id="loginPhone"|id="signupPhone"|otpPanel|Code SMS/);
});

test('TEST Pages workflow can only build against Supabase TEST', () => {
  const workflow = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
  assert.match(workflow, /SUPABASE_ENVIRONMENT:\s*test/);
  assert.match(workflow, /SUPABASE_PROJECT_REF:\s*efwkgksgpcwjcjbzwtia/);
  assert.match(workflow, /https:\/\/efwkgksgpcwjcjbzwtia\.supabase\.co/);
  assert.doesNotMatch(workflow, /SUPABASE_ENVIRONMENT:\s*production|gsjuduwnqnrpaxrekiwc|ALLOW_PRODUCTION_PUBLIC_CLIENT/);
});

test('candidate activation requires confirmed email and reconciles profile from pre-registration', () => {
  assert.match(activation, /email_confirmed_at/);
  assert.match(activation, /email=eq\.\$\{encodeURIComponent\(email\)\}/);
  assert.match(activation, /concours:\s*preregistration\.target_exam\s*\|\|\s*preregistration\.pathway/);
  assert.doesNotMatch(activation, /phone_confirmed_at|normalizeCiPhone|Vérifiez d’abord votre numéro/);
});

test('les huit services candidats utilisent les Edge Functions Supabase et jamais Netlify', () => {
  const names = ['candidate-list-homework','candidate-list-payment-adjustments','candidate-list-support-tickets','candidate-list-videos','candidate-reply-support-ticket','candidate-request-payment-adjustment','candidate-submit-homework','submit-support-ticket'];
  for (const name of names) {
    assert.match(portal, new RegExp('\\/functions\\/v1\\/' + name));
  }
  assert.doesNotMatch(portal, /\\/\\.netlify\\/functions\\/(candidate-list-homework|candidate-list-payment-adjustments|candidate-list-support-tickets|candidate-list-videos|candidate-reply-support-ticket|candidate-request-payment-adjustment|candidate-submit-homework|submit-support-ticket)/);
  assert.match(portal, /apikey:\\s*integration\\.publishableKey/);
});
