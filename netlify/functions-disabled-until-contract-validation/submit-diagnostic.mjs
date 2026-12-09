import {randomBytes} from 'node:crypto';
import {json,supabaseRequest,cors,normalizeCiPhone} from '../shared/payment-core.mjs';
import {rateLimit} from '../shared/payment-guards.mjs';
const ip = event => String(event.headers?.['x-nf-client-connection-ip']||'unknown').slice(0,128);
export async function handler(event){
 const h=cors(event,'POST, OPTIONS');if(!h)return json(403,{ok:false,error:'Origine non autorisée.'});
 if(event.httpMethod==='OPTIONS')return {statusCode:204,headers:h,body:''};
 if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},h);
 if(Buffer.byteLength(event.body||'','utf8')>12000)return json(413,{ok:false,error:'Formulaire trop volumineux.'},h);
 let d;try{d=JSON.parse(event.body||'{}')}catch{return json(400,{ok:false,error:'Données invalides.'},h)}
 if(d.website)return json(200,{ok:true,reference:'LS-IGNORED'},h);
 const keys=['full_name','diploma','phone','target_exam','priority'];
 for(const k of keys)if(typeof d[k]!=='string'||d[k].trim().length<2)return json(400,{ok:false,error:'Veuillez vérifier les champs obligatoires.'},h);
 let phone;try{phone=normalizeCiPhone(d.phone)}catch{return json(400,{ok:false,error:'Numéro de téléphone invalide.'},h)}
 const clean={full_name:d.full_name.trim().slice(0,120),diploma:d.diploma.trim().slice(0,120),phone,target_exam:d.target_exam.trim().slice(0,160),priority:d.priority.trim().slice(0,160),details:typeof d.details==='string'?d.details.trim().slice(0,1500):''};
 try{
  const a=await rateLimit('diagnostic',ip(event),5,3600);if(!a.allowed)return json(429,{ok:false,error:'Trop de demandes depuis cette connexion. Réessayez plus tard.'},h);
  const b=await rateLimit('diagnostic',phone,2,86400);if(!b.allowed)return json(429,{ok:false,error:'Une demande récente existe déjà pour ce numéro. Contactez l’équipe si nécessaire.'},h);
  const reference='LSA-'+randomBytes(4).toString('hex').toUpperCase();
  const r=await supabaseRequest('diagnostic_requests',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({...clean,reference,service_amount:1000,payment_status:'pending',request_status:'received'})});
  if(!r.ok){console.error('diagnostic insert',r.status);return json(502,{ok:false,error:'Enregistrement non confirmé. Réessayez.'},h);}
  return json(201,{ok:true,reference,amount:1000,payment_status:'pending'},h);
 }catch(e){console.error('diagnostic submit:',e.message);return json(503,{ok:false,error:'Service momentanément indisponible.'},h)}
}
