import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const portal = readFileSync(new URL('../site/candidate-portal.js', import.meta.url), 'utf8');
const storefront = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const exercises = readFileSync(new URL('../site/public-exercises.js', import.meta.url), 'utf8');
const builder = readFileSync(new URL('../scripts/candidate-config-builder.mjs', import.meta.url), 'utf8');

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
