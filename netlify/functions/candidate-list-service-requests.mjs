import {json,cors,supabaseRequest} from '../shared/payment-core.mjs';
import {UUID_PATTERN} from '../shared/manual-payment-contract.mjs';
export async function handler(event){
 const headers=cors(event,'GET, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
 if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
 if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
 const token=String(event.headers?.authorization||event.headers?.Authorization||'').match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return json(401,{ok:false,error:'Session candidat requise.'},headers);
 try{
  const base=process.env.SUPABASE_URL?.replace(/\/$/,'');const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!key)throw new Error('SERVER_CONFIG_MISSING');
  const who=await fetch(`${base}/auth/v1/user`,{headers:{apikey:key,Authorization:`Bearer ${token}`}});
  if(!who.ok)return json(401,{ok:false,error:'Session invalide.'},headers);
  const user=await who.json();
  if(!user?.id||!UUID_PATTERN.test(user.id)||!user.email_confirmed_at||typeof user.email!=='string')return json(403,{ok:false,error:'Adresse e-mail vérifiée requise.'},headers);
  const email=user.email.trim().toLowerCase();
  const profile=await supabaseRequest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,role&limit=1`);
  if(!profile.ok)throw new Error('PROFILE_LOOKUP_FAILED');
  const p=(await profile.json())[0];
  if(!p||p.role!=='candidate')return json(403,{ok:false,error:'Compte candidat requis.'},headers);
  if(p.email&&String(p.email).trim().toLowerCase()!==email)return json(403,{ok:false,error:'Adresse e-mail du profil non concordante.'},headers);
  const requests=await supabaseRequest(`candidate_service_requests?email=eq.${encodeURIComponent(email)}&service_type=in.(registration,plan_cadenas,moteur_urgence,coffre_fort,premium_guide)&select=id,reference,service_type,expected_amount,request_status,payment_status,details,deliverable_status,deliverable_note,deliverable_document_id,delivered_at,created_at&order=created_at.desc&limit=50`);
  if(!requests.ok)throw new Error('SERVICE_REQUEST_LOOKUP_FAILED');
  return json(200,{ok:true,requests:await requests.json()},headers);
 }catch(error){console.error('candidate-list-service-requests:',error.message);return json(503,{ok:false,error:'Demandes de paiement indisponibles.'},headers);}
}
