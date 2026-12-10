import test from 'node:test';
import assert from 'node:assert/strict';
import { handler as submitManualPayment } from '../netlify/functions/submit-manual-payment.mjs';
import { handler as adminListPayments } from '../netlify/functions/admin-list-payments.mjs';
import { handler as adminVerifyPayment } from '../netlify/functions/admin-verify-payment.mjs';

const candidateId = '11111111-1111-4111-8111-111111111111';
const adminId = '33333333-3333-4333-8333-333333333333';
const proofPath = `${candidateId}/22222222-2222-4222-8222-222222222222.png`;
const origin = 'https://test.example';
const event = (method, body = '', authorization = 'Bearer valid-token') => ({
  httpMethod: method,
  headers: { origin, authorization },
  body: typeof body === 'string' ? body : JSON.stringify(body)
});

function setupEnv() {
  process.env.ALLOWED_ORIGINS = origin;
  process.env.SUPABASE_URL = 'https://test-project.supabase.co';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_unit_test';
  process.env.RATE_LIMIT_PEPPER = 'test-rate-limit-pepper-12345678901234567890';
}

function mockFetch(routes) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    const route = routes.find(item => String(url).includes(item.match));
    if (!route) throw new Error(`Unexpected fetch: ${url}`);
    const payload = typeof route.body === 'function' ? route.body({ url: String(url), options, calls }) : route.body;
    return new Response(JSON.stringify(payload ?? []), { status: route.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

test('soumission insère uniquement les colonnes présentes dans le contrat payments', async () => {
  setupEnv();
  let inserted;
  const mock = mockFetch([
    { match: '/auth/v1/user', body: { id: candidateId, email:'awa@example.com', email_confirmed_at:'2026-12-09T08:00:00Z' } },
    { match: '/rest/v1/profiles?', body: [{ id: candidateId, display_name: 'Candidat test', email:'awa@example.com', role: 'candidate' }] },
    { match: '/rest/v1/payments?', body: [] },
    { match: '/rest/v1/inscriptions?', body: [{ id: '77777777-7777-4777-8777-777777777777', status: 'approved', tuition_due:20000, registration_fee:2000 }] },
    { match: '/rest/v1/rpc/consume_payment_rate_limit', body: [{ allowed: true, hits: 1, retry_after_seconds: 0 }] },
    { match: '/rest/v1/payments', body: ({ options }) => { inserted = JSON.parse(options.body); return [{ id: '44444444-4444-4444-8444-444444444444', ...inserted }]; } },
    {match:'/rest/v1/email_notification_outbox',body:[{id:'77777777-7777-4777-8777-777777777777'}]},
    {match:'/functions/v1/dispatch-email-notifications',body:{ok:true,sent:1}}
  ]);
  try {
    const response = await submitManualPayment(event('POST', { service_code: 'scolarite', amount: 10000, inscription_id:'77777777-7777-4777-8777-777777777777', method: 'wave', reference: 'WAVE-REF-123', proof_path: proofPath }));
    assert.equal(response.statusCode, 201);
    assert.equal(inserted.user_id, candidateId);
    assert.equal(inserted.payment_type, 'tuition');
    assert.equal(inserted.reference, 'WAVE-REF-123');
    assert.deepEqual(Object.keys(inserted).sort(), ['amount','inscription_id','method','payment_type','proof_path','reference','service_code','service_label','status','submitted_at','user_id'].sort());
    assert.equal(inserted.service_code, 'scolarite');
    assert.equal(inserted.service_label, 'Scolarité');
    for (const forbidden of ['candidate_name','candidate_phone','provider_reference','provider_status','currency','diagnostic_request_id','service_request_id']) assert.equal(forbidden in inserted, false);
  } finally { mock.restore(); }
});

test('soumission refuse un montant de scolarité incompatible avec le dû de l’inscription', async () => {
  setupEnv();
  const mock=mockFetch([
    {match:'/auth/v1/user',body:{id:candidateId,email:'awa@example.com',email_confirmed_at:'2026-12-09T08:00:00Z'}},
    {match:'/rest/v1/profiles?',body:[{id:candidateId,email:'awa@example.com',role:'candidate'}]},
    {match:'/rest/v1/payments?',body:[]},
    {match:'/rest/v1/inscriptions?',body:[{id:'77777777-7777-4777-8777-777777777777',status:'approved',tuition_due:20000,registration_fee:2000}]}
  ]);
  try{const response=await submitManualPayment(event('POST',{service_code:'scolarite',amount:15000,inscription_id:'77777777-7777-4777-8777-777777777777',method:'wave',reference:'WAVE-REF-15000',proof_path:proofPath}));assert.equal(response.statusCode,409);assert.match(JSON.parse(response.body).error,/Montant non conforme/);}finally{mock.restore();}
});

test('soumission permet une nouvelle déclaration d’Auscultation après rejet avec une nouvelle référence', async () => {
  setupEnv();let inserted;
  const mock=mockFetch([
    {match:'/auth/v1/user',body:{id:candidateId,email:'awa@example.com',email_confirmed_at:'2026-12-09T08:00:00Z'}},
    {match:'/rest/v1/profiles?',body:[{id:candidateId,email:'awa@example.com',role:'candidate'}]},
    {match:'/rest/v1/payments?',body:[]},
    {match:'/rest/v1/diagnostic_requests?',body:[{id:'77777777-7777-4777-8777-777777777777',payment_status:'rejected',request_status:'received'}]},
    {match:'/rest/v1/rpc/consume_payment_rate_limit',body:[{allowed:true,hits:1,retry_after_seconds:0}]},
    {match:'/rest/v1/payments',body:({options})=>{inserted=JSON.parse(options.body);return [{id:'99999999-9999-4999-8999-999999999999',...inserted}];}},
    {match:'/rest/v1/email_notification_outbox',body:[{id:'77777777-7777-4777-8777-777777777777'}]},
    {match:'/functions/v1/dispatch-email-notifications',body:{ok:true,sent:1}}
  ]);
  try{const response=await submitManualPayment(event('POST',{service_code:'auscultation',amount:1000,diagnostic_request_id:'77777777-7777-4777-8777-777777777777',method:'manual',reference:'NEW-DIAGNOSTIC-REF',proof_path:proofPath}));assert.equal(response.statusCode,201);assert.equal(inserted.diagnostic_request_id,'77777777-7777-4777-8777-777777777777');}finally{mock.restore();}
});

test('soumission refuse une adresse e-mail non vérifiée', async () => {
  setupEnv();
  const mock=mockFetch([
    {match:'/auth/v1/user',body:{id:candidateId,email:'awa@example.com',email_confirmed_at:null}},
    {match:'/rest/v1/profiles?',body:[{id:candidateId,email:'awa@example.com',role:'candidate'}]}
  ]);
  try{const response=await submitManualPayment(event('POST',{service_code:'scolarite',amount:10000,inscription_id:'77777777-7777-4777-8777-777777777777',method:'wave',reference:'PHONE-MISMATCH-1',proof_path:proofPath}));assert.equal(response.statusCode,403);assert.match(JSON.parse(response.body).error,/Adresse e-mail non vérifiée/);}finally{mock.restore();}
});

test('soumission refuse un justificatif appartenant à un autre compte', async () => {
  setupEnv();
  const mock = mockFetch([{ match: '/auth/v1/user', body: { id: candidateId, email:'awa@example.com', email_confirmed_at:'2026-12-09T08:00:00Z' } }, {match:'/rest/v1/profiles?',body:[{id:candidateId,email:'awa@example.com',role:'candidate'}]}]);
  try {
    const response = await submitManualPayment(event('POST', { service_code: 'inscription', amount: 2000, service_request_id:'88888888-8888-4888-8888-888888888888', inscription_id:'77777777-7777-4777-8777-777777777777', method: 'manual', reference: 'REF-123', proof_path: `${adminId}/22222222-2222-4222-8222-222222222222.pdf` }));
    assert.equal(response.statusCode, 403);
  } finally { mock.restore(); }
});

test('soumission détecte un doublon pending et ne crée pas un second paiement', async () => {
  setupEnv();
  const mock = mockFetch([
    { match: '/auth/v1/user', body: { id: candidateId, email:'awa@example.com', email_confirmed_at:'2026-12-09T08:00:00Z' } },
    { match: '/rest/v1/profiles?', body: [{ id: candidateId, email:'awa@example.com', role: 'candidate' }] },
    { match: '/rest/v1/payments?', body: [{ id: '55555555-5555-4555-8555-555555555555', user_id: candidateId, payment_type: 'inscription', service_code:'inscription', service_request_id:'88888888-8888-4888-8888-888888888888', inscription_id:'77777777-7777-4777-8777-777777777777', reference: 'REF-123', amount: 2000, status: 'pending' }] }
  ]);
  try {
    const response = await submitManualPayment(event('POST', { service_code: 'inscription', amount: 2000, service_request_id:'88888888-8888-4888-8888-888888888888', inscription_id:'77777777-7777-4777-8777-777777777777', method: 'manual', reference: 'REF-123', proof_path: proofPath }));
    assert.equal(response.statusCode, 200);
    assert.equal(JSON.parse(response.body).duplicate, true);
    assert.equal(mock.calls.filter(call => call.options.method === 'POST').length, 0);
  } finally { mock.restore(); }
});

test('file administrative lit seulement les colonnes existantes et enrichit via profiles', async () => {
  setupEnv();
  const mock = mockFetch([
    { match: '/auth/v1/user', body: { id: adminId } },
    { match: '/rest/v1/profiles?', body: [{ role: 'admin' }] },
    { match: '/rest/v1/payments?', body: [{ id: '66666666-6666-4666-8666-666666666666', user_id: candidateId, amount: 2000, method: 'wave', reference: 'REF-123', payment_type: 'inscription', status: 'pending', proof_path: proofPath, submitted_at: '2026-12-08T10:00:00Z' }] },
    { match: '/rest/v1/profiles?', body: [{ id: candidateId, display_name: 'Candidate Name', phone: '+2250700000000' }] }
  ]);
  // Le mock distingue les deux lectures profiles dans l'ordre d'appel.
  const originalFetch = globalThis.fetch;
  let profileCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    const u = String(url);
    if (u.includes('/auth/v1/user')) return new Response(JSON.stringify({ id: adminId }), { status: 200 });
    if (u.includes('/rest/v1/profiles?')) {
      profileCalls++;
      return new Response(JSON.stringify(profileCalls === 1 ? [{ role: 'admin' }] : [{ id: candidateId, display_name: 'Candidate Name', phone: '+2250700000000' }]), { status: 200 });
    }
    if (u.includes('/rest/v1/payments?')) return new Response(JSON.stringify([{ id: '66666666-6666-4666-8666-666666666666', user_id: candidateId, amount: 2000, method: 'wave', reference: 'REF-123', payment_type: 'tuition', inscription_id:'77777777-7777-4777-8777-777777777777', status: 'pending', proof_path: proofPath, submitted_at: '2026-12-08T10:00:00Z' }]), { status: 200 });
    if (u.includes('/rest/v1/inscriptions?')) return new Response(JSON.stringify([{id:'77777777-7777-4777-8777-777777777777',formation:'CAP Instituteur',status:'approved'}]),{status:200});
    throw new Error(`Unexpected fetch ${u}`);
  };
  try {
    const response = await adminListPayments(event('GET'));
    assert.equal(response.statusCode, 200);
    const payment = JSON.parse(response.body).payments[0];
    assert.equal(payment.candidate_name, 'Candidate Name');
    assert.equal(payment.candidate_phone, '+2250700000000');
    assert.equal(payment.service_label, 'Scolarité');
    assert.equal(payment.formation,'CAP Instituteur');
  } finally { globalThis.fetch = originalFetch; mock.restore(); }
});

test('endpoint admin refuse un rejet sans motif', async () => {
  setupEnv();
  const response = await adminVerifyPayment(event('POST', { payment_id: '77777777-7777-4777-8777-777777777777', decision: 'rejected', reason: '   ' }));
  assert.equal(response.statusCode, 400);
});

test('soumission manuelle refuse une requête sans JWT avant tout appel Supabase', async () => {
  setupEnv();
  const response = await submitManualPayment({ httpMethod: 'POST', headers: { origin }, body: '{}' });
  assert.equal(response.statusCode, 401);
});

test('soumission manuelle refuse une origine non autorisée', async () => {
  setupEnv();
  const response = await submitManualPayment({ httpMethod: 'POST', headers: { origin: 'https://evil.example', authorization: 'Bearer valid-token' }, body: '{}' });
  assert.equal(response.statusCode, 403);
});

test('file administrative refuse un compte qui ne possède pas le rôle admin', async () => {
  setupEnv();
  const mock = mockFetch([
    { match: '/auth/v1/user', body: { id: candidateId, email:'awa@example.com', email_confirmed_at:'2026-12-09T08:00:00Z' } },
    { match: '/rest/v1/profiles?', body: [{ role: 'candidate' }] }
  ]);
  try {
    const response = await adminListPayments(event('GET'));
    assert.equal(response.statusCode, 403);
  } finally { mock.restore(); }
});

test('validation admin transmet au RPC uniquement l’identifiant admin authentifié', async () => {
  setupEnv();
  let rpcBody;
  const mock = mockFetch([
    { match: '/auth/v1/user', body: { id: adminId } },
    { match: '/rest/v1/profiles?', body: [{ role: 'admin' }] },
    { match: '/rest/v1/rpc/admin_verify_payment', body: ({ options }) => { rpcBody = JSON.parse(options.body); return { ok: true }; } }
  ]);
  try {
    const response = await adminVerifyPayment(event('POST', {
      payment_id: '77777777-7777-4777-8777-777777777777',
      decision: 'confirmed',
      p_admin_id: candidateId
    }));
    assert.equal(response.statusCode, 200);
    assert.equal(rpcBody.p_admin_id, adminId);
    assert.equal(rpcBody.p_decision, 'confirmed');
  } finally { mock.restore(); }
});
