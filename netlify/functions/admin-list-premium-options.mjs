import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateAdmin } from '../shared/admin-auth.mjs';

export async function handler(event) {
  const headers=cors(event,'GET, OPTIONS');
  if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  try{
    const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const [paymentsRes,docsRes]=await Promise.all([
      supabaseRequest('payments?status=eq.confirmed&service_code=in.(coffre_fort,guides_premium)&select=id,user_id,amount,reference,service_code,service_label,confirmed_at&order=confirmed_at.desc&limit=100'),
      supabaseRequest('documents?is_premium=eq.true&select=id,title,description,is_premium,access_level&order=created_at.desc&limit=100')
    ]);
    if(!paymentsRes.ok||!docsRes.ok)throw new Error('PREMIUM_LOOKUP_FAILED');
    const payments=await paymentsRes.json();const documents=await docsRes.json();
    const ids=[...new Set(payments.map(p=>p.user_id).filter(Boolean))];let profiles=[];let access=[];
    if(ids.length){const list=ids.map(id=>`"${id}"`).join(',');const [pr,ar]=await Promise.all([
      supabaseRequest(`profiles?id=in.(${encodeURIComponent(list)})&select=id,display_name,phone`),
      supabaseRequest(`premium_access?user_id=in.(${encodeURIComponent(list)})&select=user_id,document_id,active,expires_at`)
    ]);if(!pr.ok||!ar.ok)throw new Error('PREMIUM_ENRICHMENT_FAILED');profiles=await pr.json();access=await ar.json();}
    const profileMap=new Map(profiles.map(p=>[p.id,p]));
    return json(200,{ok:true,payments:payments.map(p=>({...p,candidate_name:profileMap.get(p.user_id)?.display_name||'Candidat',candidate_phone:profileMap.get(p.user_id)?.phone||'',granted_document_ids:access.filter(a=>a.user_id===p.user_id&&a.active).map(a=>a.document_id)})),documents},headers);
  }catch(error){console.error('admin-list-premium-options:',error.message);return json(503,{ok:false,error:'Droits Premium indisponibles.'},headers);}
}
