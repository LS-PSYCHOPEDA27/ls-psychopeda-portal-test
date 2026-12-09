import {json,cors,supabaseRequest} from '../shared/payment-core.mjs';
import {authenticateAdmin} from '../shared/admin-auth.mjs';
import {UUID_PATTERN} from '../shared/manual-payment-contract.mjs';
export async function handler(event){
  const headers=cors(event,'POST, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  let b;try{b=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
  const id=b.lesson_id==null?null:String(b.lesson_id);const courseId=String(b.course_id||'');
  if((id&&!UUID_PATTERN.test(id))||!UUID_PATTERN.test(courseId)||!['free','partial','full'].includes(b.access_level)||String(b.title||'').trim().length<3||String(b.body_md||'').trim().length<3)return json(400,{ok:false,error:'Vérifiez le cours, le titre, le contenu et le niveau d’accès.'},headers);
  try{const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const r=await supabaseRequest('rpc/admin_upsert_lesson',{method:'POST',body:JSON.stringify({p_lesson_id:id,p_course_id:courseId,p_title:String(b.title).trim(),p_body_md:String(b.body_md).trim(),p_position:Number.isInteger(b.position)?b.position:0,p_access_level:b.access_level,p_is_published:b.is_published===true,p_admin_id:auth.user.id})});
    if(!r.ok)throw new Error('LESSON_UPSERT_FAILED');return json(200,{ok:true,lesson_id:await r.json()},headers);
  }catch(error){console.error('admin-upsert-lesson:',error.message);return json(503,{ok:false,error:'Enregistrement de la leçon indisponible. Vérifiez la migration.'},headers);}
}
