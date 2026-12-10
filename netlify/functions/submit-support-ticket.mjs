import { randomBytes } from 'node:crypto';
import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { rateLimit } from '../shared/payment-guards.mjs';
import { authenticateCandidate } from '../shared/candidate-auth.mjs';
import { validateSupportTicket } from '../shared/support-ticket-contract.mjs';
import { sendAdminNotification } from '../shared/email-notifications.mjs';
const reference = () => 'LST-' + Date.now().toString(36).toUpperCase() + '-' + randomBytes(4).toString('hex').toUpperCase();
export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS'); if (!headers) return json(403,{ok:false,error:'Origine non autorisée.'});
  if (event.httpMethod === 'OPTIONS') return {statusCode:204,headers,body:''};
  if (event.httpMethod !== 'POST') return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  if (Buffer.byteLength(event.body || '', 'utf8') > 7000) return json(413,{ok:false,error:'Demande trop volumineuse.'},headers);
  let input; try { input=JSON.parse(event.body || '{}'); } catch { return json(400,{ok:false,error:'Données invalides.'},headers); }
  const valid=validateSupportTicket(input); if(!valid.ok)return json(400,{ok:false,error:valid.error},headers);
  try {
    const auth=await authenticateCandidate(event); if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const limit=await rateLimit('support-ticket',auth.user.id,5,86400);
    if(!limit.allowed)return json(429,{ok:false,error:'Limite quotidienne de demandes atteinte.'},{...headers,'Retry-After':String(limit.retryAfter)});
    const row={...valid.row,user_id:auth.user.id,email:auth.email,reference:reference()};
    const inserted=await supabaseRequest('support_tickets',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(row)});
    if(!inserted.ok){console.error('submit-support-ticket insert:',await inserted.text());throw new Error('SUPPORT_TICKET_INSERT_FAILED');}
    const ticket=(await inserted.json())[0]; if(!ticket?.id)throw new Error('SUPPORT_TICKET_ID_MISSING');
    const mail=await sendAdminNotification({subject:'Nouveau message candidat — '+row.reference,text:['Nouveau ticket de support LS-PSYCHOPEDA.','Référence : '+row.reference,'Candidat : '+(auth.profile.display_name||auth.email),'E-mail : '+auth.email,'Catégorie : '+row.category,'Objet : '+row.subject,'Message : '+row.description].join('\n')});
    return json(201,{ok:true,ticket:{id:ticket.id,reference:ticket.reference,status:ticket.status},notification_sent:mail.sent,notification_reason:mail.reason||null,message:'Votre demande a été enregistrée.'},headers);
  } catch(error){console.error('submit-support-ticket:',error.message);return json(503,{ok:false,error:'Assistance temporairement indisponible. Réessayez plus tard.'},headers);}
}
