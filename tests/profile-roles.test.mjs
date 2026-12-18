import test from 'node:test';
import assert from 'node:assert/strict';
import { getProfileRoles, hasProfileRole } from '../site/profile-roles.js';

test('un candidat conserve uniquement le rôle candidat', () => {
  assert.deepEqual(getProfileRoles({ role: 'candidate', roles: ['candidate'] }), ['candidate']);
  assert.equal(hasProfileRole({ role: 'candidate', roles: ['candidate'] }, 'candidate'), true);
  assert.equal(hasProfileRole({ role: 'candidate', roles: ['candidate'] }, 'admin'), false);
});

test('un profil à double rôle ouvre les deux espaces', () => {
  const profile = { role: 'admin', roles: ['admin', 'candidate'] };
  assert.equal(hasProfileRole(profile, 'candidate'), true);
  assert.equal(hasProfileRole(profile, 'admin'), true);
});

test('un profil administratif exclusif ne reçoit pas le rôle candidat', () => {
  const profile = { role: 'admin', roles: ['admin'] };
  assert.equal(hasProfileRole(profile, 'admin'), true);
  assert.equal(hasProfileRole(profile, 'candidate'), false);
});

test('repli temporaire sur role pour les profils antérieurs à la migration', () => {
  assert.deepEqual(getProfileRoles({ role: 'candidate' }), ['candidate']);
  assert.equal(hasProfileRole({ role: 'admin' }, 'admin'), true);
});

test('les rôles inconnus et les valeurs non-tableaux sont ignorés', () => {
  assert.deepEqual(getProfileRoles({ role: 'candidate', roles: ['admin', 'owner', null] }), ['admin']);
  assert.equal(hasProfileRole({ roles: ['admin'] }, 'owner'), false);
});
