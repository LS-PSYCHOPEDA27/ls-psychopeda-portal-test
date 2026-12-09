import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateAdmin } from '../shared/admin-auth.mjs';
export async function handler(event){
  const headers=cors(event,'GET, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  try{const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const r=await supabaseRequest('support_tickets?select=*,support_ticket_messages(id,sender_role,message,created_at)&order=created_at.desc&limit=200');if(!r.ok)throw new Error('ADMIN_SUPPORT_LIST_FAILED');
    return json(200,{ok:true,tickets:await r.json()},headers);
  }catch(error){console.error('admin-list-support-tickets:',error.message);return json(503,{ok:false,error:'File d’assistance indisponible.'},headers);}
}
