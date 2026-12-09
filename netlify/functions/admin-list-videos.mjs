import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateAdmin } from '../shared/admin-auth.mjs';
export async function handler(event){
  const headers=cors(event,'GET, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  try{const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const r=await supabaseRequest('video_library?select=*&order=position.asc,created_at.desc&limit=300');if(!r.ok)throw new Error('VIDEO_LIST_FAILED');return json(200,{ok:true,videos:await r.json()},headers);
  }catch(error){console.error('admin-list-videos:',error.message);return json(503,{ok:false,error:'Catalogue vidéo indisponible.'},headers);}
}
