import {json,cors,supabaseRequest} from '../shared/payment-core.mjs';
import {getVerifiedExerciseVisitor} from '../shared/daily-exercise-auth.mjs';
export async function handler(event){
  const headers=cors(event,'GET, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  try{const visitor=await getVerifiedExerciseVisitor(event);if(!visitor.ok)return json(visitor.statusCode,{ok:false,error:visitor.error},headers);
    const result=await supabaseRequest('rpc/get_daily_exercise_quota',{method:'POST',body:JSON.stringify({p_visitor_key_hash:visitor.visitorKeyHash})});
    if(!result.ok)throw new Error('QUOTA_LOOKUP_FAILED');return json(200,{ok:true,...await result.json()},headers);
  }catch(error){console.error('daily-exercise-quota:',error.message);return json(503,{ok:false,error:'Compteur des essais indisponible. Vérifiez la migration.'},headers);}
}
