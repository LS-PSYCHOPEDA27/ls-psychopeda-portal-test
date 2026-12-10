import {json,cors} from '../shared/payment-core.mjs';
import {authenticateCandidate} from '../shared/candidate-auth.mjs';
import {sendAdminNotification} from '../shared/email-notifications.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function handler(event){
 const headers=cors(event,'POST,OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
 let b;try{b=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
 const assignment=String(b.assignment_id||''),submission=String(b.submission_text||'').trim().replace(/[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f]/g,'').slice(0,12000);
 if(!UUID.test(assignment)||submission.length<5)return json(400,{ok:false,error:'Sélectionnez un devoir et saisissez une réponse suffisante.'},headers);
 try{
  const a=await authenticateCandidate(event);if(!a.ok)return json(a.statusCode,{ok:false,error:a.error},headers);
  const base=process.env.SUPABASE_URL?.replace(/\\/$/,'');const key=process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY;if(!base||!key)throw new Error('SUPABASE_PUBLIC_KEY_MISSING');
  const r=await fetch(base+'/rest/v1/homework_submissions',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+a.token,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({assignment_id:assignment,user_id:a.user.id,submission_text:submission,status:'submitted'})});
  if(!r.ok){const detail=await r.text();console.error('candidate-submit-homework:',detail);if(detail.includes('homework_submissions_assignment_id_user_id_key'))return json(409,{ok:false,error:'Vous avez déjà remis ce devoir. Contactez l’équipe pour un complément.'},headers);return json(409,{ok:false,error:'Remise refusée : vérifiez vos droits d’accès et la date limite.'},headers);}
  const saved=(await r.json())[0]||null;
  const mail=await sendAdminNotification({eventType:'candidate_homework_submission',sourceTable:'homework_submissions',sourceId:saved?.id||null,subject:'Nouveau devoir remis — LS-PSYCHOPEDA',text:['Un candidat vient de remettre un devoir.','Candidat : '+(a.profile.display_name||a.email),'E-mail : '+a.email,'Devoir : '+assignment,'Réponse : '+submission].join('\n')});
  return json(201,{ok:true,submission:saved,notification_sent:mail.sent,notification_reason:mail.reason||null},headers);
 }catch(e){console.error('candidate-submit-homework:',e.message);return json(503,{ok:false,error:'Remise du devoir indisponible.'},headers);}
}
