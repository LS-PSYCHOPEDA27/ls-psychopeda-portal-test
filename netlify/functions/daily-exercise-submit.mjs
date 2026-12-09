import {json,cors,supabaseRequest} from '../shared/payment-core.mjs';
import {getVerifiedExerciseVisitor} from '../shared/daily-exercise-auth.mjs';
import {UUID_PATTERN} from '../shared/manual-payment-contract.mjs';
export async function handler(event){
  const headers=cors(event,'POST, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  let body;try{body=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
  const exerciseId=String(body.exercise_id||'');const selected=Number(body.selected_index);const requestId=String(body.request_id||'');
  if(exerciseId.length<1||exerciseId.length>120||!Number.isInteger(selected)||selected<0||selected>3||!UUID_PATTERN.test(requestId))return json(400,{ok:false,error:'Réponse ou identifiant invalide.'},headers);
  try{
    const visitor=await getVerifiedExerciseVisitor(event);if(!visitor.ok)return json(visitor.statusCode,{ok:false,error:visitor.error},headers);
    const today=new Date().toISOString().slice(0,10);
    const exercise=await supabaseRequest(`daily_exercises?id=eq.${encodeURIComponent(exerciseId)}&exercise_date=eq.${today}&is_published=eq.true&select=id,answer_index&limit=1`);
    if(!exercise.ok)throw new Error('EXERCISE_LOOKUP_FAILED');const item=(await exercise.json())[0];if(!item)return json(404,{ok:false,error:'Cet exercice n’est plus disponible.'},headers);
    const delay=Number(process.env.DAILY_EXERCISE_CORRECTION_DELAY_MINUTES);
    if(!Number.isInteger(delay)||delay<5||delay>10080)throw new Error('DAILY_EXERCISE_CORRECTION_DELAY_NOT_CONFIGURED');
    const correctionAvailableAt=new Date(Date.now()+delay*60000).toISOString();
    const result=await supabaseRequest('rpc/submit_daily_exercise_answer',{method:'POST',body:JSON.stringify({p_visitor_key_hash:visitor.visitorKeyHash,p_exercise_id:exerciseId,p_request_id:requestId,p_selected_index:selected,p_answer_index:item.answer_index,p_is_correct:selected===item.answer_index,p_correction_available_at:correctionAvailableAt})});
    if(!result.ok)throw new Error('EXERCISE_SUBMISSION_FAILED');const outcome=await result.json();
    if(outcome.status==='quota_exhausted')return json(429,{ok:false,...outcome,message:'Vos deux essais gratuits sont épuisés. Contactez la Direction pour connaître les modalités d’accès.'},headers);
    return json(200,{ok:true,status:outcome.status,attempts_used:outcome.attempts_used,attempts_remaining:outcome.attempts_remaining,correction_available_at:outcome.correction_available_at,message:outcome.status==='duplicate'?'Cette réponse a déjà été enregistrée.':'Réponse enregistrée. La correction sera accessible après le délai prévu.'},headers);
  }catch(error){console.error('daily-exercise-submit:',error.message);return json(503,{ok:false,error:'Enregistrement de la réponse indisponible. Aucun essai ne doit être considéré comme consommé.'},headers);}
}
