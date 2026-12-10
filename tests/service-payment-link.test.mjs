import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handler as submitManualPayment} from '../netlify/functions/submit-manual-payment.mjs';
import {handler as listCandidateRequests} from '../netlify/functions/candidate-list-service-requests.mjs';

const userId='11111111-1111-4111-8111-111111111111';
const requestId='44444444-4444-4444-8444-444444444444';
const origin='https://test.example';
const event=(method,body='{}')=>({httpMethod:method,headers:{origin,authorization:'Bearer candidate-token','x-nf-client-connection-ip':'192.0.2.4'},body:typeof body==='string'?body:JSON.stringify(body)});
function setup(){process.env.ALLOWED_ORIGINS=origin;process.env.SUPABASE_URL='https://test-project.supabase.co';process.env.SUPABASE_SECRET_KEY='sb_secret_unit_test';process.env.RATE_LIMIT_PEPPER='unit-test-rate-limit-pepper-0123456789012345';}
function mockFetch(fn){const original=globalThis.fetch;const calls=[];globalThis.fetch=async(url,options={})=>{const u=String(url);calls.push({url:u,options});const v=fn(u,options,calls);if(!v)throw new Error(`Unexpected fetch ${u}`);return new Response(JSON.stringify(v.body??[]),{status:v.status??200,headers:{'Content-Type':'application/json'}});};return{calls,restore:()=>{globalThis.fetch=original;}};}
const paymentBody={service_code:'plan_cadenas',amount:1000,method:'manual',reference:'PC-REF-001',proof_path:`${userId}/22222222-2222-4222-8222-222222222222.pdf`,service_request_id:requestId};

test('paiement PLAN-CADENAS est lié à une demande de la même adresse e-mail',async()=>{
  setup();let inserted;
  const mock=mockFetch((url,options)=>{
    if(url.includes('/auth/v1/user'))return{body:{id:userId,email:'candidate@example.com',email_confirmed_at:'2026-12-09T08:00:00Z'}};
    if(url.includes('/rest/v1/profiles?'))return{body:[{id:userId,email:'candidate@example.com',role:'candidate',access_mode:'active'}]};
    if(url.includes('/rest/v1/payments?'))return{body:[]};
    if(url.includes('/rest/v1/candidate_service_requests?'))return{body:[{id:requestId,service_type:'plan_cadenas',email:'candidate@example.com',expected_amount:1000,payment_status:'pending'}]};
    if(url.includes('/rest/v1/rpc/consume_payment_rate_limit'))return{body:[{allowed:true,hits:1,retry_after_seconds:0}]};
    if(url.endsWith('/rest/v1/payments')){inserted=JSON.parse(options.body);return{body:[{id:'66666666-6666-4666-8666-666666666666',...inserted}]};}
    if(url.includes('/rest/v1/email_notification_outbox'))return{body:[{id:'77777777-7777-4777-8777-777777777777'}]};
    if(url.includes('/functions/v1/dispatch-email-notifications'))return{body:{ok:true,sent:1}};
  });
  try{const r=await submitManualPayment(event('POST',paymentBody));assert.equal(r.statusCode,201);assert.equal(inserted.service_request_id,requestId);assert.equal(inserted.service_code,'plan_cadenas');}finally{mock.restore();}
});

test('paiement service refuse une demande appartenant à une autre adresse e-mail',async()=>{
  setup();const mock=mockFetch(url=>{
    if(url.includes('/auth/v1/user'))return{body:{id:userId,email:'candidate@example.com',email_confirmed_at:'2026-12-09T08:00:00Z'}};
    if(url.includes('/rest/v1/profiles?'))return{body:[{id:userId,email:'candidate@example.com',role:'candidate',access_mode:'active'}]};
    if(url.includes('/rest/v1/payments?'))return{body:[]};
    if(url.includes('/rest/v1/candidate_service_requests?'))return{body:[]};
  });
  try{const r=await submitManualPayment(event('POST',paymentBody));assert.equal(r.statusCode,409);}finally{mock.restore();}
});

test('candidat reçoit son historique de demandes après vérification de son e-mail',async()=>{
  setup();const mock=mockFetch(url=>{
    if(url.includes('/auth/v1/user'))return{body:{id:userId,email:'candidate@example.com',email_confirmed_at:'2026-12-09T08:00:00Z'}};
    if(url.includes('/rest/v1/profiles?'))return{body:[{id:userId,phone:'+2250700000000',role:'candidate'}]};
    if(url.includes('/rest/v1/candidate_service_requests?'))return{body:[{id:requestId,service_type:'plan_cadenas',expected_amount:1000,payment_status:'pending'}]};
  });
  try{const r=await listCandidateRequests(event('GET'));assert.equal(r.statusCode,200);assert.equal(JSON.parse(r.body).requests[0].id,requestId);}finally{mock.restore();}
});

test('tableau candidat propose le choix de la demande liée au paiement',()=>{
  const html=readFileSync(new URL('../site/espace-candidat.html',import.meta.url),'utf8');
  const js=readFileSync(new URL('../site/candidate-portal.js',import.meta.url),'utf8');
  assert.match(html,/id=\"manualServiceRequest\"/);
  assert.match(html,/id=\"manualInscription\"/);
  assert.match(js,/candidate-list-service-requests/);
  assert.match(js,/service_request_id/);
  assert.match(js,/tuition_due/);
  assert.match(js,/candidatePayments/);
});
