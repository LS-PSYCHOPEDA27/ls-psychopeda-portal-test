import test from 'node:test';
import assert from 'node:assert/strict';
import { handler as adminUpsert } from '../netlify/functions/admin-upsert-video.mjs';
import { handler as adminList } from '../netlify/functions/admin-list-videos.mjs';
import { handler as candidateList } from '../netlify/functions/candidate-list-videos.mjs';
const admin='33333333-3333-4333-8333-333333333333',candidate='11111111-1111-4111-8111-111111111111';
const origin='https://test.example';const event=(method,body={},auth='Bearer token')=>({httpMethod:method,headers:{origin,authorization:auth},body:JSON.stringify(body)});
function setup(routes){process.env.ALLOWED_ORIGINS=origin;process.env.SUPABASE_URL='https://test-project.supabase.co';process.env.SUPABASE_SECRET_KEY='sb_secret_test';process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_test';const old=fetch;const calls=[];globalThis.fetch=async(url,options={})=>{calls.push({url:String(url),options});const route=routes.find(r=>String(url).includes(r.match));if(!route)throw new Error(`Unexpected fetch ${url}`);const body=typeof route.body==='function'?route.body({url:String(url),options,calls}):route.body;return new Response(JSON.stringify(body??[]),{status:route.status??200,headers:{'Content-Type':'application/json'}});};return{calls,restore:()=>globalThis.fetch=old};}

test('admin video save refuses publication until provider and HTTPS playback URL are configured',async()=>{
 const mock=setup([{match:'/auth/v1/user',body:{id:admin}},{match:'/rest/v1/profiles?',body:[{id:admin,role:'admin'}]}]);
 try{const r=await adminUpsert(event('POST',{title:'Cours de logique',subject:'logique',content_type:'cours',provider:'unconfigured',access_level:'free',is_published:true}));assert.equal(r.statusCode,400);assert.match(JSON.parse(r.body).error,/fournisseur et de l’URL/);}finally{mock.restore();}
});

test('admin video list is protected by admin role',async()=>{
 const mock=setup([{match:'/auth/v1/user',body:{id:admin}},{match:'/rest/v1/profiles?',body:[{id:admin,role:'admin'}]},{match:'/rest/v1/video_library?',body:[]}]);
 try{const r=await adminList(event('GET'));assert.equal(r.statusCode,200);}finally{mock.restore();}
});

test('candidate video catalogue uses the candidate JWT so RLS controls entitlements',async()=>{
 let request;const mock=setup([{match:'/auth/v1/user',body:{id:candidate,email:'awa@example.com',email_confirmed_at:'2026-12-09T09:00:00Z'}},{match:'/rest/v1/profiles?',body:[{id:candidate,email:'awa@example.com',role:'candidate'}]},{match:'/rest/v1/video_library?',body:({url,options})=>{request={url,headers:options.headers};return[];}}]);
 try{const r=await candidateList(event('GET'));assert.equal(r.statusCode,200);assert.match(request.headers.Authorization,/Bearer token/);assert.equal(request.headers.apikey,'sb_publishable_test');}finally{mock.restore();}
});
