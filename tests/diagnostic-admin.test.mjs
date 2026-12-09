import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handler as listDiagnostics} from '../netlify/functions/admin-list-diagnostic-requests.mjs';
import {handler as updateDiagnostic} from '../netlify/functions/admin-update-diagnostic-request.mjs';
const adminId='33333333-3333-4333-8333-333333333333';const requestId='44444444-4444-4444-8444-444444444444';const origin='https://test.example';
const event=(method,body='{}')=>({httpMethod:method,headers:{origin,authorization:'Bearer admin-token'},body:typeof body==='string'?body:JSON.stringify(body)});
function setup(){process.env.ALLOWED_ORIGINS=origin;process.env.SUPABASE_URL='https://test-project.supabase.co';process.env.SUPABASE_SECRET_KEY='sb_secret_unit_test';}
function mockFetch(fn){const original=globalThis.fetch;globalThis.fetch=async(url,options={})=>{const u=String(url);const r=fn(u,options);if(!r)throw new Error(`Unexpected fetch ${u}`);return new Response(JSON.stringify(r.body??[]),{status:r.status??200,headers:{'Content-Type':'application/json'}});};return()=>{globalThis.fetch=original;};}

test('administrateur consulte les demandes d’Auscultation',async()=>{setup();const restore=mockFetch(url=>{if(url.includes('/auth/v1/user'))return{body:{id:adminId}};if(url.includes('/rest/v1/profiles?'))return{body:[{role:'admin'}]};if(url.includes('/rest/v1/diagnostic_requests?'))return{body:[{id:requestId,reference:'LSA-1',request_status:'received'}]};});try{const r=await listDiagnostics(event('GET'));assert.equal(r.statusCode,200);assert.equal(JSON.parse(r.body).requests[0].reference,'LSA-1');}finally{restore();}});

test('mise à jour d’Auscultation transmet le statut et l’admin vérifié au RPC',async()=>{setup();let rpc;const restore=mockFetch((url,options)=>{if(url.includes('/auth/v1/user'))return{body:{id:adminId}};if(url.includes('/rest/v1/profiles?'))return{body:[{role:'admin'}]};if(url.includes('/rest/v1/rpc/admin_update_diagnostic_request')){rpc=JSON.parse(options.body);return{body:true};}});try{const r=await updateDiagnostic(event('POST',{diagnostic_request_id:requestId,request_status:'in_review',admin_note:'Rendez-vous à planifier'}));assert.equal(r.statusCode,200);assert.equal(rpc.p_admin_id,adminId);assert.equal(rpc.p_request_status,'in_review');}finally{restore();}});

test('migration crée le suivi administratif et l’audit des demandes diagnostiques',()=>{const sql=readFileSync(new URL('../docs/migrations-local-only/20261209093000_service_request_payment_link.sql',import.meta.url),'utf8');assert.match(sql,/admin_update_diagnostic_request/);assert.match(sql,/diagnostic_requests/);assert.match(sql,/admin_audit_log/);});
