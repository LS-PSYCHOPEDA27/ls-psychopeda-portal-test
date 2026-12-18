import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticateCandidate } from '../netlify/shared/candidate-auth.mjs';
import { authenticateAdmin } from '../netlify/shared/admin-auth.mjs';

const userId = '11111111-1111-4111-8111-111111111111';
const event = { headers: { authorization: 'Bearer test-user-token' } };
function setup() {
  process.env.SUPABASE_URL = 'https://test-project.supabase.co';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_unit_test';
}
function mockFetch(profile) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: userId }), { status: 200 });
    }
    if (String(url).includes('/rest/v1/profiles?')) {
      return new Response(JSON.stringify([profile]), { status: 200 });
    }
    throw new Error('Unexpected request: ' + url);
  };
  return () => { globalThis.fetch = original; };
}

test('un compte double candidat-administrateur passe les deux contrôles serveur', async () => {
  setup();
  const restore = mockFetch({ id: userId, role: 'admin', roles: ['admin', 'candidate'], phone: null, access_mode: 'active' });
  try {
    const candidate = await authenticateCandidate(event, { requireVerifiedPhone: false });
    const admin = await authenticateAdmin(event);
    assert.equal(candidate.ok, true);
    assert.equal(admin.ok, true);
  } finally { restore(); }
});

test('un compte administrateur exclusif ne passe pas le contrôle candidat', async () => {
  setup();
  const restore = mockFetch({ id: userId, role: 'admin', roles: ['admin'], phone: null, access_mode: 'active' });
  try {
    const candidate = await authenticateCandidate(event, { requireVerifiedPhone: false });
    const admin = await authenticateAdmin(event);
    assert.equal(candidate.ok, false);
    assert.equal(candidate.statusCode, 403);
    assert.equal(admin.ok, true);
  } finally { restore(); }
});

test('un compte candidat exclusif ne passe pas le contrôle administrateur', async () => {
  setup();
  const restore = mockFetch({ id: userId, role: 'candidate', roles: ['candidate'], phone: null, access_mode: 'active' });
  try {
    const candidate = await authenticateCandidate(event, { requireVerifiedPhone: false });
    const admin = await authenticateAdmin(event);
    assert.equal(candidate.ok, true);
    assert.equal(admin.ok, false);
    assert.equal(admin.statusCode, 403);
  } finally { restore(); }
});
