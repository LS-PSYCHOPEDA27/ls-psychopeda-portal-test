import test from 'node:test';
import assert from 'node:assert/strict';
import { handler as submitServiceRequest } from '../netlify/functions/submit-service-request.mjs';
import { handler as submitDiagnostic } from '../netlify/functions/submit-diagnostic.mjs';
import { handler as adminListRequests } from '../netlify/functions/admin-list-service-requests.mjs';
import { handler as adminUpdateRequest } from '../netlify/functions/admin-update-service-request.mjs';

const candidateId = '11111111-1111-4111-8111-111111111111';
const adminId = '33333333-3333-4333-8333-333333333333';
const requestId = '44444444-4444-4444-8444-444444444444';
const origin = 'https://test.example';
const event = (method, body = '', authorization = 'Bearer valid-token') => ({ httpMethod:method, headers:{origin,authorization,'x-nf-client-connection-ip':'192.0.2.10'}, body:typeof body==='string'?body:JSON.stringify(body) });
function env() {
  process.env.ALLOWED_ORIGINS=origin;
  process.env.SUPABASE_URL='https://test-project.supabase.co';
  process.env.SUPABASE_SECRET_KEY='sb_secret_unit_test';
  process.env.RATE_LIMIT_PEPPER='unit-test-rate-limit-pepper-0123456789012345';
}
function mockFetch(routes) {
  const original=globalThis.fetch; const calls=[];
  globalThis.fetch=async(url,options={})=>{
    const u=String(url); calls.push({url:u,options});
    const route=routes.find(r=>u.includes(r.match));
    if(!route) throw new Error(`Unexpected fetch ${u}`);
    const body=typeof route.body==='function'?route.body({url:u,options,calls}):route.body;
    return new Response(JSON.stringify(body??[]),{status:route.status??200,headers:{'Content-Type':'application/json'}});
  };
  return {calls,restore:()=>{globalThis.fetch=original;}};
}

test('formulaire public enregistre une demande sans créer de compte ni déclarer un paiement', async()=>{
  env(); let inserted;
  const mock=mockFetch([
    {match:'/rest/v1/rpc/consume_payment_rate_limit',body:[{allowed:true,hits:1,retry_after_seconds:0}]},
    {match:'/rest/v1/candidate_service_requests',body:({options})=>{inserted=JSON.parse(options.body);return [{id:requestId,...inserted}];}},
    {match:'/rest/v1/prospect_attribution_events',body:[]},
    {match:'/rest/v1/email_notification_outbox',body:[{id:'77777777-7777-4777-8777-777777777777'}]},
    {match:'/functions/v1/dispatch-email-notifications',body:{ok:true,sent:1}},
  ]);
  try {
    const response=await submitServiceRequest(event('POST',{service_type:'registration',full_name:'Awa Koffi',phone:'0700000000',email:'awa@example.com',target_exam:'CAP Instituteur',consent_contact:true}));
    assert.equal(response.statusCode,201);
    assert.equal(inserted.expected_amount,2000);
    assert.equal(inserted.payment_status,'pending');
    assert.equal(inserted.lead_source_first,'NON_IDENTIFIE');
    assert.equal('user_id' in inserted,false);
    assert.match(JSON.parse(response.body).message,/ne vaut ni inscription validée ni paiement reçu/);
  } finally { mock.restore(); }
});

test('honeypot public n’effectue aucune écriture', async()=>{
  env();
  const original=globalThis.fetch; globalThis.fetch=async()=>{throw new Error('fetch should not run');};
  try {
    const response=await submitServiceRequest(event('POST',{website:'bot'}));
    assert.equal(response.statusCode,202);
  } finally { globalThis.fetch=original; }
});

test('Auscultation exige une session candidat avec e-mail vérifié', async()=>{
  env(); let inserted;
  const mock=mockFetch([
    {match:'/auth/v1/user',body:{id:candidateId,email:'awa@example.com',email_confirmed_at:'2026-12-09T08:00:00Z'}},
    {match:'/rest/v1/profiles?',body:[{id:candidateId,email:'awa@example.com',role:'candidate'}]},
    {match:'/rest/v1/rpc/consume_payment_rate_limit',body:[{allowed:true,hits:1,retry_after_seconds:0}]},
    {match:'/rest/v1/diagnostic_requests',body:({options})=>{inserted=JSON.parse(options.body);return [{id:requestId,...inserted}];}},
    {match:'/rest/v1/prospect_attribution_events',body:[]},
    {match:'/rest/v1/email_notification_outbox',body:[{id:'77777777-7777-4777-8777-777777777777'}]},
    {match:'/functions/v1/dispatch-email-notifications',body:{ok:true,sent:1}},
  ]);
  try {
    const response=await submitDiagnostic(event('POST',{full_name:'Awa Koffi',diploma:'BAC',target_exam:'CAP Instituteur',priority:'Psychopédagogie'}));
    assert.equal(response.statusCode,201);
    assert.equal(inserted.user_id,candidateId);
    assert.equal(inserted.service_amount,1000); assert.equal(inserted.email,'awa@example.com'); assert.equal(inserted.phone,null);
    assert.equal(inserted.lead_source_first,'SITE_WEB');
    assert.equal(JSON.parse(response.body).diagnostic_request_id,requestId);
  } finally { mock.restore(); }
});

test('Auscultation refuse une adresse e-mail non vérifiée', async()=>{
  env();
  const mock=mockFetch([
    {match:'/auth/v1/user',body:{id:candidateId,email:'awa@example.com',email_confirmed_at:null}},
    {match:'/rest/v1/profiles?',body:[{id:candidateId,email:'awa@example.com',role:'candidate'}]}
  ]);
  try {
    const response=await submitDiagnostic(event('POST',{full_name:'Awa Koffi',diploma:'BAC',target_exam:'CAP',priority:'Logique'}));
    assert.equal(response.statusCode,403);
  } finally { mock.restore(); }
});

test('file des demandes est réservée à un administrateur authentifié', async()=>{
  env();
  const mock=mockFetch([
    {match:'/auth/v1/user',body:{id:adminId}},
    {match:'/rest/v1/profiles?',body:[{role:'admin'}]},
    {match:'/rest/v1/candidate_service_requests?',body:[{id:requestId,reference:'LSR-1',service_type:'registration',full_name:'Awa Koffi'}]}
  ]);
  try {
    const response=await adminListRequests(event('GET'));
    assert.equal(response.statusCode,200);
    assert.equal(JSON.parse(response.body).requests.length,1);
  } finally { mock.restore(); }
});

test('mise à jour de demande transmet uniquement l’admin authentifié au RPC', async()=>{
  env(); let rpc;
  const mock=mockFetch([
    {match:'/auth/v1/user',body:{id:adminId}},
    {match:'/rest/v1/profiles?',body:[{role:'admin'}]},
    {match:'/rest/v1/rpc/admin_update_candidate_service_request',body:({options})=>{rpc=JSON.parse(options.body);return true;}}
  ]);
  try {
    const response=await adminUpdateRequest(event('POST',{request_id:requestId,request_status:'in_review',p_admin_id:candidateId}));
    assert.equal(response.statusCode,200);
    assert.equal(rpc.p_admin_id,adminId);
    assert.equal(rpc.p_request_status,'in_review');
  } finally { mock.restore(); }
});

test('clôture d’un service exige un livrable et appelle le RPC de remise', async()=>{
  env(); let rpc;
  const mock=mockFetch([
    {match:'/auth/v1/user',body:{id:adminId}},
    {match:'/rest/v1/profiles?',body:[{role:'admin'}]},
    {match:'/rest/v1/rpc/admin_complete_service_request_with_deliverable',body:({options})=>{rpc=JSON.parse(options.body);return true;}}
  ]);
  try{
    const refused=await adminUpdateRequest(event('POST',{request_id:requestId,request_status:'completed'}));
    assert.equal(refused.statusCode,400);
    const accepted=await adminUpdateRequest(event('POST',{request_id:requestId,request_status:'completed',deliverable_note:'Rapport de diagnostic remis au candidat.'}));
    assert.equal(accepted.statusCode,200);assert.equal(rpc.p_admin_id,adminId);assert.equal(rpc.p_deliverable_note,'Rapport de diagnostic remis au candidat.');
  }finally{mock.restore();}
});

test('demande Moteur d’urgence crée une réservation en attente seulement si une campagne active existe',async()=>{
  env();let reservationRow;
  const mock=mockFetch([
    {match:'/rest/v1/rpc/consume_payment_rate_limit',body:[{allowed:true,hits:1,retry_after_seconds:0}]},
    {match:'/rest/v1/candidate_service_requests',body:({options})=>[{id:requestId,...JSON.parse(options.body)}]},
    {match:'/rest/v1/urgent_engine_campaigns?',body:[{id:'55555555-5555-4555-8555-555555555555',capacity:15}]},
    {match:'/rest/v1/urgent_engine_reservations',body:({options})=>{reservationRow=JSON.parse(options.body);return[];}},
    {match:'/rest/v1/prospect_attribution_events',body:[]},
    {match:'/rest/v1/email_notification_outbox',body:[{id:'77777777-7777-4777-8777-777777777777'}]},
    {match:'/functions/v1/dispatch-email-notifications',body:{ok:true,sent:1}}
  ]);
  try{const r=await submitServiceRequest(event('POST',{service_type:'moteur_urgence',full_name:'Awa Koffi',phone:'0700000000',email:'awa@example.com',target_exam:'CAFOP',consent_contact:true,lead_source:'WHATSAPP'}));assert.equal(r.statusCode,201);assert.equal(reservationRow.service_request_id,requestId);assert.equal(reservationRow.eligibility_status,undefined);assert.equal(reservationRow.reservation_status,undefined);}finally{mock.restore();}
});
