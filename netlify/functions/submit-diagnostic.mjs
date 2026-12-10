import { randomBytes } from 'node:crypto';
import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { rateLimit } from '../shared/payment-guards.mjs';
import { UUID_PATTERN } from '../shared/manual-payment-contract.mjs';
import { sendAdminNotification } from '../shared/email-notifications.mjs';
const clean=(value,max)=>String(value??'').trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,max);
const makeReference=()=> 'LSA-'+randomBytes(5).toString('hex').toUpperCase();
export async function handler(event) {
  const headers=cors(event,'POST, OPTIONS'); if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  if(Buffer.byteLength(event.body||'','utf8')>8000)return json(413,{ok:false,error:'Formulaire trop volumineux.'},headers);
  const token=String(event.headers?.authorization||event.headers?.Authorization||'').match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return json(401,{ok:false,error:'Connectez-vous à votre compte candidat.'},headers);
  let body;try{body=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
  if(clean(body.website,200))return json(202,{ok:true,message:'Demande reçue.'},headers);
  const fullName=clean(body.full_name,120),diploma=clean(body.diploma,120),targetExam=clean(body.target_exam,160),priority=clean(body.priority,160),details=clean(body.details,1500);
  if(fullName.length<2||diploma.length<2||targetExam.length<2||priority.length<2)return json(400,{ok:false,error:'Veuillez renseigner le nom, le diplôme, le concours et le besoin prioritaire.'},headers);
  try{
    const base=process.env.SUPABASE_URL?.replace(/\/$/,'');const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
    if(!base||!key)throw new Error('SERVER_CONFIG_MISSING');
    const who=await fetch(base+'/auth/v1/user',{headers:{apikey:key,Authorization:'Bearer '+token}});
    if(!who.ok)return json(401,{ok:false,error:'Session invalide ou expirée.'},headers);
    const user=await who.json();
    if(!user?.id||!UUID_PATTERN.test(user.id)||!user.email||!user.email_confirmed_at)return json(403,{ok:false,error:'Vérifiez votre adresse e-mail avant de demander une Auscultation.'},headers);
    const email=String(user.email).trim().toLowerCase();
    const profileRes=await supabaseRequest('profiles?id=eq.'+encodeURIComponent(user.id)+'&select=id,email,role,display_name&limit=1');
    if(!profileRes.ok)throw new Error('PROFILE_LOOKUP_FAILED');const profile=(await profileRes.json())[0];
    if(!profile||profile.role!=='candidate')return json(403,{ok:false,error:'Compte candidat requis.'},headers);
    if(profile.email&&profile.email.toLowerCase()!==email)return json(403,{ok:false,error:'Adresse e-mail du profil différente du compte authentifié.'},headers);
    if(!profile.email){const sync=await supabaseRequest('profiles?id=eq.'+encodeURIComponent(user.id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({email})});if(!sync.ok)throw new Error('PROFILE_EMAIL_SYNC_FAILED');}
    const limit=await rateLimit('diagnostic','diagnostic:'+user.id,3,86400);
    if(!limit.allowed)return json(429,{ok:false,error:'Une demande récente existe déjà pour ce compte. Contactez la Direction si nécessaire.'},{...headers,'Retry-After':String(limit.retryAfter)});
    const reference=makeReference();
    const source=['FACEBOOK','YOUTUBE','WHATSAPP','SMS','EMAIL','SITE_WEB','PARRAINAGE','AUTRE'].includes(clean(body.lead_source,30).toUpperCase())?clean(body.lead_source,30).toUpperCase():'SITE_WEB';
    const row={user_id:user.id,email,reference,full_name:fullName,diploma,phone:null,target_exam:targetExam,priority,details,service_amount:1000,payment_status:'pending',request_status:'received',lead_source_first:source,lead_source_last:source,utm_source:clean(body.utm_source,120)||null,utm_medium:clean(body.utm_medium,120)||null,utm_campaign:clean(body.utm_campaign,160)||null,campaign_code:clean(body.campaign_code,120)||null};
    const inserted=await supabaseRequest('diagnostic_requests',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(row)});
    if(!inserted.ok){console.error('submit-diagnostic insert:',await inserted.text());throw new Error('DIAGNOSTIC_INSERT_FAILED');}
    const records=await inserted.json();if(!records[0]?.id)throw new Error('DIAGNOSTIC_ID_MISSING');
    const mail=await sendAdminNotification({subject:'Nouvelle demande d’Auscultation — '+reference,text:['Nouvelle demande d’Auscultation LS-PSYCHOPEDA.','Référence : '+reference,'Nom : '+fullName,'E-mail : '+email,'Diplôme : '+diploma,'Concours : '+targetExam,'Besoin prioritaire : '+priority,'Précisions : '+(details||'Aucune')].join('\n')});
    return json(201,{ok:true,diagnostic_request_id:records[0].id,reference,amount:1000,payment_status:'pending',notification_sent:mail.sent,notification_reason:mail.reason||null,message:'Demande enregistrée. Vous pouvez maintenant déclarer le paiement de 1 000 F CFA dans votre espace candidat.'},headers);
  }catch(error){console.error('submit-diagnostic:',error.message);return json(503,{ok:false,error:'Service d’Auscultation indisponible. Aucun paiement ni accès n’a été enregistré.'},headers);}
}
