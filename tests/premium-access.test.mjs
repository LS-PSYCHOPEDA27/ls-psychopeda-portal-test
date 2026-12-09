import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handler as listPremium } from '../netlify/functions/admin-list-premium-options.mjs';
import { handler as grantPremium } from '../netlify/functions/admin-grant-premium-access.mjs';

const adminId='33333333-3333-4333-8333-333333333333';
const paymentId='44444444-4444-4444-8444-444444444444';
const docId='55555555-5555-4555-8555-555555555555';
const userId='11111111-1111-4111-8111-111111111111';
const origin='https://test.example';
const event=(method,body='{}')=>({httpMethod:method,headers:{origin,authorization:'Bearer admin-token'},body:typeof body==='string'?body:JSON.stringify(body)});
function setup(){process.env.ALLOWED_ORIGINS=origin;process.env.SUPABASE_URL='https://test-project.supabase.co';process.env.SUPABASE_SECRET_KEY='sb_secret_unit_test';}
function mockFetch(fn){const original=globalThis.fetch;const calls=[];globalThis.fetch=async(url,options={})=>{const u=String(url);calls.push({url:u,options});const v=fn(u,options,calls);if(!v)throw new Error(`Unexpected fetch ${u}`);return new Response(JSON.stringify(v.body??[]),{status:v.status??200,headers:{'Content-Type':'application/json'}});};return{calls,restore:()=>{globalThis.fetch=original;}};}

test('admin liste les paiements Premium confirmés et les documents éligibles',async()=>{
  setup();const mock=mockFetch(url=>{
    if(url.includes('/auth/v1/user'))return{body:{id:adminId}};
    if(url.includes('/rest/v1/profiles?')&&url.includes('select=role'))return{body:[{role:'admin'}]};
    if(url.includes('/rest/v1/payments?'))return{body:[{id:paymentId,user_id:userId,service_code:'guides_premium',status:'confirmed'}]};
    if(url.includes('/rest/v1/documents?'))return{body:[{id:docId,title:'Guide logique',is_premium:true}]};
    if(url.includes('/rest/v1/profiles?'))return{body:[{id:userId,display_name:'Awa Koffi',phone:'+2250700000000'}]};
    if(url.includes('/rest/v1/premium_access?'))return{body:[]};
  });
  try{const r=await listPremium(event('GET'));assert.equal(r.statusCode,200);assert.equal(JSON.parse(r.body).payments[0].candidate_name,'Awa Koffi');assert.equal(JSON.parse(r.body).documents[0].id,docId);}finally{mock.restore();}
});

test('attribution Premium appelle le RPC avec le compte admin authentifié',async()=>{
  setup();let rpc;const mock=mockFetch((url,options)=>{
    if(url.includes('/auth/v1/user'))return{body:{id:adminId}};
    if(url.includes('/rest/v1/profiles?'))return{body:[{role:'admin'}]};
    if(url.includes('/rest/v1/rpc/admin_grant_premium_access')){rpc=JSON.parse(options.body);return{body:true};}
  });
  try{const r=await grantPremium(event('POST',{payment_id:paymentId,document_id:docId,p_admin_id:userId}));assert.equal(r.statusCode,200);assert.equal(rpc.p_admin_id,adminId);assert.equal(rpc.p_payment_id,paymentId);assert.equal(rpc.p_document_id,docId);}finally{mock.restore();}
});

test('migration Premium impose un droit explicite sur les documents Premium et un audit admin',()=>{
  const sql=readFileSync(new URL('../docs/migrations-local-only/20261209090000_premium_access_entitlement.sql',import.meta.url),'utf8');
  assert.match(sql,/is_premium = true and .*candidate_has_premium_access/s);
  assert.match(sql,/payment_not_confirmed/);
  assert.match(sql,/admin_audit_log/);
  assert.match(sql,/premium_access_user_document_key/);
});
