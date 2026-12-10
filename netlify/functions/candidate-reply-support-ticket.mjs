import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateCandidate } from '../shared/candidate-auth.mjs';
import { validateSupportReply } from '../shared/support-ticket-contract.mjs';
import { rateLimit } from '../shared/payment-guards.mjs';
import { sendAdminNotification } from '../shared/email-notifications.mjs';
export async function handler(event) {
  const headers=cors(event,'POST, OPTIONS'); if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  let input;try{input=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
  const valid=validateSupportReply(input);if(!valid.ok)return json(400,{ok:false,error:valid.error},headers);
  try{
    const auth=await authenticateCandidate(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const limit=await rateLimit('support-ticket-reply',auth.user.id,20,86400);if(!limit.allowed)return json(429,{ok:false,error:'Limite quotidienne de réponses atteinte.'},{...headers,'Retry-After':String(limit.retryAfter)});
    const found=await supabaseRequest('support_tickets?id=eq.'+encodeURIComponent(valid.row.ticket_id)+'&user_id=eq.'+encodeURIComponent(auth.user.id)+'&status=in.(received,in_progress,waiting_candidate)&select=id,reference,subject&limit=1');
    if(!found.ok)throw new Error('SUPPORT_TICKET_LOOKUP_FAILED');const ticket=(await found.json())[0];if(!ticket)return json(404,{ok:false,error:'Ticket introuvable ou fermé.'},headers);
    const messageRow={...valid.row,sender_id:auth.user.id,sender_role:'candidate',sender_email:auth.email};
    const inserted=await supabaseRequest('support_ticket_messages',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify(messageRow)});
    if(!inserted.ok){console.error('candidate-reply-support-ticket:',await inserted.text());throw new Error('SUPPORT_REPLY_INSERT_FAILED');}
    const mail=await sendAdminNotification({subject:'Réponse d’un candidat — '+ticket.reference,text:['Nouvelle réponse dans un ticket LS-PSYCHOPEDA.','Référence : '+ticket.reference,'Objet : '+ticket.subject,'E-mail candidat : '+auth.email,'Message : '+valid.row.message].join('\n')});
    return json(201,{ok:true,notification_sent:mail.sent,notification_reason:mail.reason||null,message:'Votre réponse a été ajoutée au ticket.'},headers);
  }catch(error){console.error('candidate-reply-support-ticket:',error.message);return json(503,{ok:false,error:'Réponse non enregistrée.'},headers);}
}
