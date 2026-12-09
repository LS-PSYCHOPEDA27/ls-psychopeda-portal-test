import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateAdmin } from '../shared/admin-auth.mjs';
import { validateSupportReply, validateSupportStatus } from '../shared/support-ticket-contract.mjs';
export async function handler(event){
  const headers=cors(event,'POST, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  let input;try{input=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
  const status=validateSupportStatus(input);if(!status.ok)return json(400,{ok:false,error:status.error},headers);
  const ticketId=String(input.ticket_id||'');if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ticketId))return json(400,{ok:false,error:'Référence de ticket invalide.'},headers);
  let reply=null;if(String(input.message||'').trim()){const checked=validateSupportReply({ticket_id:ticketId,message:input.message});if(!checked.ok)return json(400,{ok:false,error:checked.error},headers);reply=checked.row.message;}
  try{const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const patch={status:status.row.status,updated_at:new Date().toISOString(),...(status.row.status==='resolved'||status.row.status==='closed'?{resolved_at:new Date().toISOString()}:{})};
    const updated=await supabaseRequest(`support_tickets?id=eq.${encodeURIComponent(ticketId)}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(patch)});if(!updated.ok)throw new Error('SUPPORT_TICKET_UPDATE_FAILED');const rows=await updated.json();if(!rows.length)return json(404,{ok:false,error:'Ticket introuvable.'},headers);
    if(reply){const inserted=await supabaseRequest('support_ticket_messages',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({ticket_id:ticketId,sender_id:auth.user.id,sender_role:'admin',message:reply})});if(!inserted.ok)throw new Error('SUPPORT_ADMIN_REPLY_FAILED');}
    await supabaseRequest('admin_audit_log',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({table_name:'support_tickets',record_id:ticketId,action:`status_${status.row.status}`,actor_user_id:auth.user.id,new_data:{status:status.row.status,note:status.row.note||null}})});
    return json(200,{ok:true,message:'Ticket mis à jour.'},headers);
  }catch(error){console.error('admin-update-support-ticket:',error.message);return json(503,{ok:false,error:'Mise à jour du ticket impossible.'},headers);}
}
