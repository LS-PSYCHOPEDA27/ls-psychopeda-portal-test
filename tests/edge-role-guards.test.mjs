import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const candidateAuthFiles = [
  'supabase/functions/submit-manual-payment/index.ts',
  'supabase/functions/submit-diagnostic/index.ts',
  'supabase/functions/daily-exercise-list/index.ts',
  'supabase/functions/daily-exercise-submit/index.ts',
  'supabase/functions/daily-exercise-quota/index.ts',
  'supabase/functions/daily-exercise-correction/index.ts',
  'supabase/functions/candidate-portal-api/index.ts',
  'supabase/functions/candidate-list-service-requests/index.ts',
  'supabase/functions/activate-candidate-account/index.ts',
  'supabase/functions/candidate-list-homework/_shared/candidate-auth.ts',
  'supabase/functions/candidate-list-payment-adjustments/_shared/candidate-auth.ts',
  'supabase/functions/candidate-list-support-tickets/_shared/candidate-auth.ts',
  'supabase/functions/candidate-list-videos/_shared/candidate-auth.ts',
  'supabase/functions/candidate-reply-support-ticket/_shared/candidate-auth.ts',
  'supabase/functions/candidate-request-payment-adjustment/_shared/candidate-auth.ts',
  'supabase/functions/candidate-submit-homework/_shared/candidate-auth.ts',
  'supabase/functions/submit-support-ticket/_shared/candidate-auth.ts'
];

test('toutes les Edge Functions candidat autorisent un profil portant le rôle candidat', () => {
  for (const path of candidateAuthFiles) {
    const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
    assert.match(source, /roles/,`champ roles absent dans ${path}`);
    assert.match(source, /roles.*includes\("candidate"\)/,`contrôle candidat multi-rôle absent dans ${path}`);
  }
});

test('les Edge Functions administratives contrôlent le rôle admin dans roles', () => {
  for (const path of [
    '../supabase/functions/admin-list-service-requests/index.ts',
    '../supabase/functions/admin-update-service-request/index.ts'
  ]) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(source, /select=role,roles/);
    assert.match(source, /profile\.roles\.includes\("admin"\)/);
  }
});



test('une session authentifiée ne peut pas modifier les rôles du profil', () => {
  const source = readFileSync(new URL('../docs/migrations-local-only/20261218093000_protect_profile_roles_test.sql', import.meta.url), 'utf8');
  assert.match(source, /protect_profile_role_memberships/);
  assert.match(source, /auth\.role\(\)/);
  assert.match(source, /profile_role_membership_managed_server_side/);
  assert.match(source, /REVOKE UPDATE \(role, roles\)/);
});

test('l’espace candidat et l’administration sont affichés selon les rôles réellement attribués', () => {
  const source = readFileSync(new URL('../site/candidate-portal.js', import.meta.url), 'utf8');
  assert.match(source, /select\('id,email,display_name,phone,concours,role,roles,/);
  assert.match(source, /hasProfileRole\(profile, 'candidate'\)/);
  assert.match(source, /hasProfileRole\(profile, 'admin'\)/);
  assert.match(source, /classList\.toggle\('hidden', !hasCandidateRole\)/);
  assert.match(source, /if \(!hasCandidateRole && hasAdminRole\).*adminTabButton/);
});

test('la migration protège les rôles et conserve les contrôles d’accès candidat et admin', () => {
  const source = readFileSync(new URL('../docs/migrations-local-only/20261218090000_multi_role_profiles_test.sql', import.meta.url), 'utf8');
  assert.match(source, /profiles_roles_valid_check/);
  assert.match(source, /REVOKE ALL ON FUNCTION private\.has_profile_role/);
  assert.match(source, /private\.candidate_access_level/);
  assert.match(source, /private\.candidate_is_active/);
  assert.match(source, /'candidate' = ANY\(roles\)/);
});


test('l’activation du compte candidat exige une demande d’inscription préalable liée au même e-mail', () => {
  const source = readFileSync(new URL('../supabase/functions/activate-candidate-account/index.ts', import.meta.url), 'utf8');
  const lookup = source.indexOf('candidate_service_requests?email=eq.');
  const profileCreate = source.indexOf('db("profiles",{method:"POST"');
  assert.notEqual(lookup, -1, 'la demande d’inscription préalable doit être recherchée');
  assert.notEqual(profileCreate, -1, 'la création du profil candidat doit être présente');
  assert.ok(lookup < profileCreate, 'le contrôle d’inscription doit précéder la création du profil');
  assert.match(source, /service_type=eq\.registration/);
  assert.match(source, /request_status=in\.\(received,in_review\)/);
  assert.match(source, /Aucune demande d’inscription préalable/);
  assert.match(source, /roles:\["candidate"\]/);
});
