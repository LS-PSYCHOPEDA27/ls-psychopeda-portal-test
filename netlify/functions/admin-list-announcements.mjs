import { json,cors,supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateAdmin } from '../shared/admin-auth.mjs';
export async function handler(event){
  const headers=cors(event,'GET, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  try{const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const result=await supabaseRequest('announcements?select=id,title,body,audience,is_published,publish_at,expires_at,created_at,updated_at&order=created_at.desc&limit=100');
    if(!result.ok)throw new Error('ANNOUNCEMENT_LIST_FAILED');
    return json(200,{ok:true,announcements:await result.json()},headers);
  }catch(error){console.error('admin-list-announcements:',error.message);return json(503,{ok:false,error:'Gestion des annonces indisponible.'},headers);}
}
