import test from 'node:test';
import assert from 'node:assert/strict';
import { handler as activateCandidate } from '../netlify/functions/activate-candidate-account.mjs';
import { handler as adminListInscriptions } from '../netlify/functions/admin-list-inscriptions.mjs';
import { handler as adminUpdateInscription } from '../netlify/functions/admin-update-inscription.mjs';

const userId='11111111-1111-4111-8111-111111111111';
const adminId='33333333-3333-4333-8333-333333333333';
const inscriptionId='44444444-4444-4444-8444-444444444444';
const origin='https://test.example';
const event=(method,body='{}',authorization='Bearer valid-token')=>({httpMethod:method,headers:{origin,authorization},body:typeof body==='string'?body:JSON.stringify(body)});
function setup(){process.env.ALLOWED_ORIGINS=origin;process.env.SUPABASE_URL='https://test-project.supabase.co';process.env.SUPABASE_SECRET_KEY='sb_secret_unit_test';}
function mockFetch(fn){const original=globalThis.fetch;const calls=[];globalThis.fetch=async(url,options={})=>{const u=String(url);calls.push({url:u,options});const result=fn(u,options,calls);if(!result)throw new Error(`Unexpected fetch ${u}`);return new Response(JSON.stringify(result.body??[]),{status:result.status??200,headers:{'Content-Type':'application/json'}});};return{calls,restore:()=>{globalThis.fetch=original;}};}

test('activation candidat exige une adresse e-mail confirmée, une préinscription et crée profil + inscription pending',async()=>{
  setup();const inserted=[];
  const mock=mockFetch((url,options)=>{
    if(url.includes('/auth/v1/user'))return{body:{id:userId,email:'awa@example.ci',email_confirmed_at:'2026-12-09T08:00:00Z'}};
    if(url.includes('/rest/v1/profiles?'))return{body:[]};
    if(url.includes('/rest/v1/candidate_service_requests?'))return{body:[{id:'55555555-5555-4555-8555-555555555555',full_name:'Awa Koffi',email:'awa@example.ci',phone:null,pathway:'Concours directs',target_exam:'CAFOP'}]};
    if(url.endsWith('/rest/v1/profiles')){inserted.push(JSON.parse(options.body));return{body:[]};}
    if(url.includes('/rest/v1/inscriptions?'))return{body:[]};
    if(url.endsWith('/rest/v1/inscriptions')){inserted.push(JSON.parse(options.body));return{body:[{id:inscriptionId,status:'pending'}]};}
    if(url.includes('/auth/v1/admin/users/')){inserted.push(JSON.parse(options.body));return{body:{id:userId,app_metadata:{role:'candidate'}}};}
  });
  try{
    const response=await activateCandidate(event('POST'));
    assert.equal(response.statusCode,200);
    assert.equal(inserted[0].role,'candidate');
    assert.equal(inserted[0].email,'awa@example.ci');
    assert.equal(inserted[0].concours,'CAFOP');
    assert.equal(inserted[1].status,'pending');
    assert.equal(inserted[1].formation,'CAFOP');
    assert.equal(inserted[2].app_metadata.role,'candidate');
    assert.match(JSON.parse(response.body).message,/reste en attente/);
  }finally{mock.restore();}
});

test('activation refuse une adresse e-mail non confirmée',async()=>{
  setup();const mock=mockFetch(url=>url.includes('/auth/v1/user')?{body:{id:userId,phone:'+2250700000000',phone_confirmed_at:null}}:null);
  try{const response=await activateCandidate(event('POST'));assert.equal(response.statusCode,403);}finally{mock.restore();}
});

test('administration liste les inscriptions avec les coordonnées du profil',async()=>{
  setup();const mock=mockFetch(url=>{
    if(url.includes('/auth/v1/user'))return{body:{id:adminId}};
    if(url.includes('/rest/v1/profiles?')&&url.includes('select=role'))return{body:[{role:'admin'}]};
    if(url.includes('/rest/v1/inscriptions?'))return{body:[{id:inscriptionId,user_id:userId,formation:'CAP Instituteur',status:'pending'}]};
    if(url.includes('/rest/v1/profiles?'))return{body:[{id:userId,display_name:'Awa Koffi',phone:'+2250700000000'}]};
  });
  try{const response=await adminListInscriptions(event('GET'));assert.equal(response.statusCode,200);assert.equal(JSON.parse(response.body).inscriptions[0].candidate_name,'Awa Koffi');}finally{mock.restore();}
});

test('décision administrative inscription utilise le RPC et l’identifiant admin authentifié',async()=>{
  setup();let rpc;
  const mock=mockFetch((url,options)=>{
    if(url.includes('/auth/v1/user'))return{body:{id:adminId}};
    if(url.includes('/rest/v1/profiles?'))return{body:[{role:'admin'}]};
    if(url.includes('/rest/v1/rpc/admin_update_candidate_inscription')){rpc=JSON.parse(options.body);return{body:true};}
  });
  try{const response=await adminUpdateInscription(event('POST',{inscription_id:inscriptionId,status:'approved',note:'Dossier vérifié',tuition_due:20000,registration_fee:2000,p_admin_id:userId}));assert.equal(response.statusCode,200);assert.equal(rpc.p_admin_id,adminId);assert.equal(rpc.p_status,'approved');assert.equal(rpc.p_tuition_due,20000);assert.equal(rpc.p_registration_fee,2000);}finally{mock.restore();}
});
