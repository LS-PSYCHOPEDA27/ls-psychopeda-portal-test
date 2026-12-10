import test from 'node:test';
import assert from 'node:assert/strict';
import { handler as submit } from '../netlify/functions/submit-support-ticket.mjs';
import { handler as listCandidate } from '../netlify/functions/candidate-list-support-tickets.mjs';
import { handler as replyCandidate } from '../netlify/functions/candidate-reply-support-ticket.mjs';
import { handler as listAdmin } from '../netlify/functions/admin-list-support-tickets.mjs';
import { handler as updateAdmin } from '../netlify/functions/admin-update-support-ticket.mjs';
const candidate='11111111-1111-4111-8111-111111111111';
const admin='33333333-3333-4333-8333-333333333333';
const ticket='44444444-4444-4444-8444-444444444444';
const origin='https://test.example';
const event=(method,body={},auth='Bearer token')=>({httpMethod:method,headers:{origin,authorization:auth},body:JSON.stringify(body)});
function setup(routes){process.env.ALLOWED_ORIGINS=origin;process.env.SUPABASE_URL='https://test-project.supabase.co';process.env.SUPABASE_SECRET_KEY='sb_secret_test';process.env.RATE_LIMIT_PEPPER='support-rate-limit-pepper-0123456789012345';const old=fetch;const calls=[];globalThis.fetch=async(url,options={})=>{calls.push({url:String(url),options});const route=routes.find(r=>String(url).includes(r.match));if(!route)throw new Error(`Unexpected fetch ${url}`);const body=typeof route.body==='function'?route.body({url:String(url),options,calls}):route.body;return new Response(JSON.stringify(body??[]),{status:route.status??200,headers:{'Content-Type':'application/json'}});};return{calls,restore:()=>globalThis.fetch=old};}

test('candidate creates a private support ticket after verified email login',async()=>{
 let inserted;const mock=setup([
  {match:'/auth/v1/user',body:{id:candidate,email:'awa@example.com',email_confirmed_at:'2026-12-09T09:00:00Z'}},
  {match:'/rest/v1/profiles?',body:[{id:candidate,email:'awa@example.com',role:'candidate',phone:'+2250700000000',access_mode:'active'}]},
  {match:'/rest/v1/rpc/consume_payment_rate_limit',body:[{allowed:true,retry_after_seconds:0}]},
  {match:'/rest/v1/support_tickets',body:({options})=>{inserted=JSON.parse(options.body);return[{id:ticket,...inserted}];}},
  {match:'/rest/v1/email_notification_outbox',body:[{id:'77777777-7777-4777-8777-777777777777'}]},
  {match:'/functions/v1/dispatch-email-notifications',body:{ok:true,sent:1}}
 ]);
 try{const r=await submit(event('POST',{category:'paiement',subject:'Paiement non visible',description:'Mon justificatif a été transmis mais reste en attente.'}));assert.equal(r.statusCode,201);assert.equal(inserted.user_id,candidate);assert.equal(inserted.status,'received');assert.match(JSON.parse(r.body).ticket.reference,/^LST-/);}finally{mock.restore();}
});

test('candidate ticket list is filtered to the authenticated user',async()=>{
 let requested='';const mock=setup([
  {match:'/auth/v1/user',body:{id:candidate,email:'awa@example.com',email_confirmed_at:'2026-12-09T09:00:00Z'}},
  {match:'/rest/v1/profiles?',body:[{id:candidate,email:'awa@example.com',role:'candidate',phone:'+2250700000000'}]},
  {match:'/rest/v1/support_tickets?',body:({url})=>{requested=url;return[{id:ticket,user_id:candidate}];}}
 ]);
 try{const r=await listCandidate(event('GET'));assert.equal(r.statusCode,200);assert.match(requested,/user_id=eq\./);assert.equal(JSON.parse(r.body).tickets.length,1);}finally{mock.restore();}
});

test('candidate cannot reply to a ticket owned by another account',async()=>{
 const mock=setup([
  {match:'/auth/v1/user',body:{id:candidate,email:'awa@example.com',email_confirmed_at:'2026-12-09T09:00:00Z'}},
  {match:'/rest/v1/profiles?',body:[{id:candidate,email:'awa@example.com',role:'candidate'}]},
  {match:'/rest/v1/rpc/consume_payment_rate_limit',body:[{allowed:true,retry_after_seconds:0}]},
  {match:'/rest/v1/support_tickets?',body:[]}
 ]);
 try{const r=await replyCandidate(event('POST',{ticket_id:ticket,message:'Je complète ma demande.'}));assert.equal(r.statusCode,404);}finally{mock.restore();}
});

test('admin support queue and status update require admin identity',async()=>{
 let patchBody;const mock=setup([
  {match:'/auth/v1/user',body:{id:admin}},
  {match:'/rest/v1/profiles?',body:[{id:admin,role:'admin'}]},
  {match:'/rest/v1/support_tickets?id=',body:({options})=>{patchBody=JSON.parse(options.body);return[{id:ticket,status:patchBody.status}];}},
  {match:'/rest/v1/support_tickets?',body:[{id:ticket,reference:'LST-1'}]},
  {match:'/rest/v1/admin_audit_log',body:[]}
 ]);
 try{const l=await listAdmin(event('GET'));assert.equal(l.statusCode,200);const u=await updateAdmin(event('POST',{ticket_id:ticket,status:'in_progress',note:'Prise en charge'}));assert.equal(u.statusCode,200);assert.equal(patchBody.status,'in_progress');}finally{mock.restore();}
});
