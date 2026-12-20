import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const manual = readFileSync(new URL('../supabase/functions/submit-manual-payment/index.ts', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../supabase/functions/admin-verify-payment/index.ts', import.meta.url), 'utf8');
const rolesMigration = readFileSync(new URL('../docs/migrations-local-only/20261218090000_multi_role_profiles_test.sql', import.meta.url), 'utf8');

test('le paiement manuel exige une session e-mail vérifiée et un profil candidat', () => {
  assert.match(manual, /email_confirmed_at/);
  assert.match(manual, /roles\.includes\("candidate"\)/);
  assert.match(manual, /profiles\?/);
});

test('le paiement manuel accepte les canaux validés mais exige un justificatif privé', () => {
  assert.match(manual, /\["manual","wave","mtn_momo","orange_money"\]/);
  assert.match(manual, /proofObjectExists\(user\.id,proof\)/);
  assert.match(manual, /PAYMENT_PROOF_BUCKET/);
  assert.match(manual, /payments\?reference=eq\./);
});

test('une déclaration manuelle reste en attente et ne débloque aucun droit', () => {
  assert.match(manual, /status:"pending"/);
  assert.match(manual, /attend la vérification de la Direction/);
  assert.doesNotMatch(manual, /status:"confirmed"/);
});

test('la validation financière passe par un administrateur et le RPC protégé', () => {
  assert.match(admin, /\\[0\\]\\?\\.role!=="admin"/);
  assert.match(admin, /profile\?\.role!=="admin"/);
  assert.match(admin, /rpc\/admin_verify_payment/);
});

test('les seuils validés d’accès partiel et complet restent inchangés', () => {
  assert.match(rolesMigration, /v_paid >= 20000/);
  assert.match(rolesMigration, /v_paid >= 10000/);
  assert.match(rolesMigration, /CEIL\(i\.tuition_due \/ 2\.0\)/);
});
