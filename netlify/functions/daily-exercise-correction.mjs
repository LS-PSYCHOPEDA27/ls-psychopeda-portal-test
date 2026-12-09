import {json,cors,supabaseRequest} from '../shared/payment-core.mjs';
import {getVerifiedExerciseVisitor} from '../shared/daily-exercise-auth.mjs';
export async function handler(event){
  const headers=cors(event,'GET, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  const exerciseId=String(event.queryStringParameters?.exercise_id||'');if(!exerciseId||exerciseId.length>120)return json(400,{ok:false,error:'Exercice invalide.'},headers);
  try{
    const visitor=await getVerifiedExerciseVisitor(event);if(!visitor.ok)return json(visitor.statusCode,{ok:false,error:visitor.error},headers);
    const result=await supabaseRequest('rpc/get_daily_exercise_correction',{method:'POST',body:JSON.stringify({p_visitor_key_hash:visitor.visitorKeyHash,p_exercise_id:exerciseId})});
    if(!result.ok)throw new Error('CORRECTION_LOOKUP_FAILED');const state=await result.json();
    if(state.status==='no_submission')return json(404,{ok:false,error:'Aucune réponse enregistrée pour cet exercice.'},headers);
    if(state.status==='locked')return json(423,{ok:false,status:'locked',correction_available_at:state.correction_available_at,message:'La correction est encore différée.'},headers);
    const exercise=await supabaseRequest(`daily_exercises?id=eq.${encodeURIComponent(exerciseId)}&select=options,explanation&limit=1`);
    if(!exercise.ok)throw new Error('CORRECTION_CONTENT_LOOKUP_FAILED');const content=(await exercise.json())[0];if(!content)return json(404,{ok:false,error:'Correction indisponible.'},headers);
    return json(200,{ok:true,status:'available',selected_index:state.selected_index,answer_index:state.answer_index,is_correct:state.is_correct,correct_answer:content.options[state.answer_index],explanation:content.explanation,submitted_at:state.submitted_at},headers);
  }catch(error){console.error('daily-exercise-correction:',error.message);return json(503,{ok:false,error:'Correction indisponible.'},headers);}
}
