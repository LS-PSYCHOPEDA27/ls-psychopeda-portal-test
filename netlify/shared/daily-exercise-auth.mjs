import {createHmac} from 'node:crypto';
import {normalizeCiPhone} from './payment-core.mjs';

export async function getVerifiedExerciseVisitor(event){
  const token=String(event.headers?.authorization||event.headers?.Authorization||'').match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return {ok:false,statusCode:401,error:'Vérifiez votre numéro par SMS pour accéder aux exercices.'};
  const base=process.env.SUPABASE_URL?.replace(/\/$/,'');
  const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!key)throw new Error('SERVER_CONFIG_MISSING');
  const response=await fetch(`${base}/auth/v1/user`,{headers:{apikey:key,Authorization:`Bearer ${token}`}});
  if(!response.ok)return {ok:false,statusCode:401,error:'Session invalide ou expirée.'};
  const user=await response.json();
  if(!user?.id||!user.phone_confirmed_at)return {ok:false,statusCode:403,error:'Le numéro de téléphone doit être vérifié par SMS.'};
  const phone=normalizeCiPhone(user.phone);
  const secret=process.env.DAILY_EXERCISE_HMAC_SECRET;
  if(!secret||secret.length<32)throw new Error('DAILY_EXERCISE_HMAC_SECRET_MISSING');
  const visitorKeyHash=createHmac('sha256',secret).update(phone).digest('hex');
  return {ok:true,user,phone,visitorKeyHash};
}
