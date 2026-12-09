import {json,cors,normalizeCiPhone} from '../shared/payment-core.mjs';
import {rateLimit} from '../shared/payment-guards.mjs';
export async function handler(event){
  const headers=cors(event,'POST, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  let body;try{body=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
  let phone;try{phone=normalizeCiPhone(body.phone);}catch{return json(400,{ok:false,error:'Numéro ivoirien invalide.'},headers);}
  try{
    const rate=await rateLimit('diagnostic',`exercise-otp:${phone}`,3,3600);
    if(!rate.allowed)return json(429,{ok:false,error:'Trop de demandes de code. Réessayez plus tard.'},{...headers,'Retry-After':String(rate.retryAfter)});
    const base=process.env.SUPABASE_URL?.replace(/\/$/,'');const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
    if(!base||!key)throw new Error('SERVER_CONFIG_MISSING');
    const created=await fetch(`${base}/auth/v1/admin/users`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({phone,phone_confirm:false,app_metadata:{role:'exercise_visitor'},user_metadata:{account_type:'exercise_visitor'}})});
    if(!created.ok){const detail=await created.text();if(!(created.status===422||created.status===409||/already.*registered|phone_exists|already exists/i.test(detail))){console.error('daily-exercise-request-otp create:',detail);throw new Error('VISITOR_ACCOUNT_CREATE_FAILED');}}
    return json(200,{ok:true,phone,message:'Numéro prêt pour la vérification. Demandez maintenant le code SMS.'},headers);
  }catch(error){console.error('daily-exercise-request-otp:',error.message);return json(503,{ok:false,error:'Envoi du code SMS indisponible. Vérifiez la configuration du fournisseur SMS.'},headers);}
}
