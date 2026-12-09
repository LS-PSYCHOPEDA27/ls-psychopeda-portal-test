import {json,cors,supabaseRequest} from '../shared/payment-core.mjs';
import {authenticateAdmin} from '../shared/admin-auth.mjs';
export async function handler(event){
  const headers=cors(event,'GET, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  try{const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const [courses,lessons]=await Promise.all([supabaseRequest('courses?select=id,subject,formation,title,description,access_level,is_published,sort_order,created_at&order=created_at.desc&limit=100'),supabaseRequest('lessons?select=id,course_id,title,body_md,position,access_level,is_published,created_at&order=course_id.asc,position.asc&limit=500')]);
    if(!courses.ok||!lessons.ok)throw new Error('COURSE_CONTENT_LOOKUP_FAILED');
    return json(200,{ok:true,courses:await courses.json(),lessons:await lessons.json()},headers);
  }catch(error){console.error('admin-list-courses:',error.message);return json(503,{ok:false,error:'Gestion des cours et leçons indisponible. Vérifiez la migration locale.'},headers);}
}
