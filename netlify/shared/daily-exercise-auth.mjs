import {createHmac} from 'node:crypto';

export async function getVerifiedExerciseVisitor(event){
  const authorization=String(event.headers?.authorization||event.headers?.Authorization||'');
  const token=authorization.toLowerCase().startsWith('bearer ')?authorization.slice(7).trim():'';
  if(!token)return {ok:false,statusCode:401,error:'Connectez-vous avec votre adresse e-mail et votre mot de passe.'};
  const base=process.env.SUPABASE_URL?.replace(/\/$/,'');
  const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!key)throw new Error('SERVER_CONFIG_MISSING');
  const response=await fetch(`${base}/auth/v1/user`,{headers:{apikey:key,Authorization:`Bearer ${token}`}});
  if(!response.ok)return {ok:false,statusCode:401,error:'Session invalide ou expirée.'};
  const user=await response.json();
  if(!user?.id||typeof user.email!=='string'||!user.email_confirmed_at)return {ok:false,statusCode:403,error:'Une adresse e-mail vérifiée est requise.'};
  const email=user.email.trim().toLowerCase();
  const secret=process.env.DAILY_EXERCISE_HMAC_SECRET;
  if(!secret||secret.length<32)throw new Error('DAILY_EXERCISE_HMAC_SECRET_MISSING');
  const visitorKeyHash=createHmac('sha256',secret).update(email).digest('hex');
  return {ok:true,user,email,visitorKeyHash};
}
