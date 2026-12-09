import test from 'node:test';
import assert from 'node:assert/strict';
import { handler as campaignUpsert } from '../netlify/functions/admin-upsert-urgent-engine-campaign.mjs';
import { handler as reservationReview } from '../netlify/functions/admin-review-urgent-engine-reservation.mjs';
import { handler as listUrgent } from '../netlify/functions/admin-list-urgent-engine.mjs';
const admin='33333333-3333-4333-8333-333333333333',campaign='55555555-5555-4555-8555-555555555555',reservation='66666666-6666-4666-8666-666666666666';
const origin='https://test.example';const event=(method,body={},auth='Bearer token')=>({httpMethod:method,headers:{origin,authorization:auth},body:JSON.stringify(body)});
function setup(routes){process.env.ALLOWED_ORIGINS=origin;process.env.SUPABASE_URL='https://test-project.supabase.co';process.env.SUPABASE_SECRET_KEY='sb_secret_test';const old=fetch;const calls=[];globalThis.fetch=async(url,options={})=>{calls.push({url:String(url),options});const route=routes.find(r=>String(url).includes(r.match));if(!route)throw new Error(`Unexpected fetch ${url}`);const body=typeof route.body==='function'?route.body({url:String(url),options,calls}):route.body;return new Response(JSON.stringify(body??[]),{status:route.status??200,headers:{'Content-Type':'application/json'}});};return{calls,restore:()=>globalThis.fetch=old};}
const adminRoutes=[{match:'/auth/v1/user',body:{id:admin}},{match:'/rest/v1/profiles?',body:[{id:admin,role:'admin'}]}];

test('campaign cannot exceed 15 places',async()=>{const mock=setup(adminRoutes);try{const r=await campaignUpsert(event('POST',{campaign_code:'LSP27',title:'Campagne urgence',capacity:16,starts_at:'2026-12-10T00:00:00Z',ends_at:'2026-12-20T00:00:00Z'}));assert.equal(r.statusCode,400);}finally{mock.restore();}});

test('campaign upsert uses an authenticated admin RPC and explicit period',async()=>{let payload;const mock=setup([...adminRoutes,{match:'/rest/v1/rpc/admin_upsert_urgent_engine_campaign',body:({options})=>{payload=JSON.parse(options.body);return campaign;}}]);try{const r=await campaignUpsert(event('POST',{campaign_code:'LSP27',title:'Campagne urgence',capacity:15,starts_at:'2026-12-10T00:00:00Z',ends_at:'2026-12-20T00:00:00Z',is_active:false}));assert.equal(r.statusCode,200);assert.equal(payload.p_capacity,15);assert.equal(payload.p_is_active,false);assert.equal(payload.p_admin_id,admin);}finally{mock.restore();}});

test('reservation approval uses atomic server RPC and admin identity',async()=>{let payload;const mock=setup([...adminRoutes,{match:'/rest/v1/rpc/admin_review_urgent_engine_reservation',body:({options})=>{payload=JSON.parse(options.body);return{ok:true,slot_number:4,status:'reserved'};}}]);try{const r=await reservationReview(event('POST',{reservation_id:reservation,decision:'approved'}));assert.equal(r.statusCode,200);assert.equal(payload.p_reservation_id,reservation);assert.equal(payload.p_admin_id,admin);}finally{mock.restore();}});

test('urgent engine admin list is protected and returns campaigns plus reservations',async()=>{const mock=setup([...adminRoutes,{match:'/rest/v1/urgent_engine_campaigns?',body:[{id:campaign,capacity:15,is_active:false}]},{match:'/rest/v1/urgent_engine_reservations?',body:[]}]);try{const r=await listUrgent(event('GET'));assert.equal(r.statusCode,200);assert.equal(JSON.parse(r.body).campaigns[0].capacity,15);}finally{mock.restore();}});
