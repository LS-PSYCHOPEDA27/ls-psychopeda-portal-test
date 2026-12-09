import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handler as publicList} from '../netlify/functions/public-list-announcements.mjs';
import {handler as adminList} from '../netlify/functions/admin-list-announcements.mjs';
import {handler as adminUpsert} from '../netlify/functions/admin-upsert-announcement.mjs';

const adminId='33333333-3333-4333-8333-333333333333';const announcementId='44444444-4444-4444-8444-444444444444';const origin='https://test.example';
const event=(method,body='{}')=>({httpMethod:method,headers:{origin,authorization:'Bearer admin-token'},body:typeof body==='string'?body:JSON.stringify(body)});
function setup(){process.env.ALLOWED_ORIGINS=origin;process.env.SUPABASE_URL='https://test-project.supabase.co';process.env.SUPABASE_SECRET_KEY='sb_secret_unit_test';}
function mockFetch(fn){const original=globalThis.fetch;const calls=[];globalThis.fetch=async(url,options={})=>{const u=String(url);calls.push({url:u,options});const v=fn(u,options,calls);if(!v)throw new Error(`Unexpected fetch ${u}`);return new Response(JSON.stringify(v.body??[]),{status:v.status??200,headers:{'Content-Type':'application/json'}});};return{calls,restore:()=>{globalThis.fetch=original;}};}

test('public announcements endpoint exposes only published public announcements',async()=>{
  setup();const mock=mockFetch(url=>url.includes('/rest/v1/announcements?')?{body:[{id:announcementId,title:'Info',body:'Contenu',audience:'all'}]}:null);
  try{const r=await publicList(event('GET'));assert.equal(r.statusCode,200);assert.equal(JSON.parse(r.body).announcements.length,1);assert.match(mock.calls[0].url,/audience=eq\.all/);assert.match(mock.calls[0].url,/is_published=eq\.true/);}finally{mock.restore();}
});

test('admin announcements list requires role admin',async()=>{
  setup();const mock=mockFetch(url=>{if(url.includes('/auth/v1/user'))return{body:{id:adminId}};if(url.includes('/rest/v1/profiles?'))return{body:[{role:'admin'}]};if(url.includes('/rest/v1/announcements?'))return{body:[{id:announcementId,title:'Info'}]};});
  try{const r=await adminList(event('GET'));assert.equal(r.statusCode,200);assert.equal(JSON.parse(r.body).announcements[0].id,announcementId);}finally{mock.restore();}
});

test('admin announcement upsert uses authenticated admin identity and RPC',async()=>{
  setup();let rpc;const mock=mockFetch((url,options)=>{if(url.includes('/auth/v1/user'))return{body:{id:adminId}};if(url.includes('/rest/v1/profiles?'))return{body:[{role:'admin'}]};if(url.includes('/rest/v1/rpc/admin_upsert_announcement')){rpc=JSON.parse(options.body);return{body:announcementId};}});
  try{const r=await adminUpsert(event('POST',{title:'Avis',body:'Texte officiel',audience:'all',is_published:true,p_admin_id:'11111111-1111-4111-8111-111111111111'}));assert.equal(r.statusCode,200);assert.equal(rpc.p_admin_id,adminId);assert.equal(rpc.p_audience,'all');}finally{mock.restore();}
});

test('announcements migration contains public, candidate and admin read policies and audit trail',()=>{
  const sql=readFileSync(new URL('../docs/migrations-local-only/20261209091000_announcements_and_service_catalog.sql',import.meta.url),'utf8');
  assert.match(sql,/announcements_public_read/);assert.match(sql,/announcements_candidate_read/);assert.match(sql,/announcements_admin_read/);assert.match(sql,/admin_audit_log/);assert.match(sql,/moteur_urgence/);
});
