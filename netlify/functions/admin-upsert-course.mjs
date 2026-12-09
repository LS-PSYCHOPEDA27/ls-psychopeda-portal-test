import {json,cors,supabaseRequest} from '../shared/payment-core.mjs';
import {authenticateAdmin} from '../shared/admin-auth.mjs';
import {UUID_PATTERN} from '../shared/manual-payment-contract.mjs';
const subjects=['logique','sgfp','psychopedagogie','opaj','culture_generale'];
export async function handler(event){
  const headers=cors(event,'POST, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  let b;try{b=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
  const id=b.course_id==null?null:String(b.course_id);if(id&&!UUID_PATTERN.test(id))return json(400,{ok:false,error:'Identifiant du cours invalide.'},headers);
  if(!subjects.includes(b.subject)||!['free','partial','full'].includes(b.access_level)||String(b.formation||'').trim().length<2||String(b.title||'').trim().length<3)return json(400,{ok:false,error:'Vérifiez la matière, le titre et le niveau d’accès.'},headers);
  try{const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const r=await supabaseRequest('rpc/admin_upsert_course',{method:'POST',body:JSON.stringify({p_course_id:id,p_subject:b.subject,p_formation:String(b.formation).trim(),p_title:String(b.title).trim(),p_description:String(b.description||''),p_access_level:b.access_level,p_is_published:b.is_published===true,p_sort_order:Number.isInteger(b.sort_order)?b.sort_order:0,p_admin_id:auth.user.id})});
    if(!r.ok)throw new Error('COURSE_UPSERT_FAILED');return json(200,{ok:true,course_id:await r.json()},headers);
  }catch(error){console.error('admin-upsert-course:',error.message);return json(503,{ok:false,error:'Enregistrement du cours indisponible. Vérifiez la migration.'},headers);}
}
