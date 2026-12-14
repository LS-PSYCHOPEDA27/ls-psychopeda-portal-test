import { json, cors, supabaseRequest } from './_shared/payment-core.ts';
import { authenticateCandidate } from './_shared/candidate-auth.ts';
import { validateSupportReply } from './_shared/support-ticket-contract.ts';
import { rateLimit } from './_shared/payment-guards.ts';
export async function handler(event) {
  const headers=cors(event,'POST, OPTIONS'); if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  let input;try{input=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
  const valid=validateSupportReply(input);if(!valid.ok)return json(400,{ok:false,error:valid.error},headers);
  try{
    const auth=await authenticateCandidate(event,{});if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const limit=await rateLimit('support-ticket-reply',auth.user.id,20,86400);if(!limit.allowed)return json(429,{ok:false,error:'Limite quotidienne de réponses atteinte.'},{...headers,'Retry-After':String(limit.retryAfter)});
    const found=await supabaseRequest(`support_tickets?id=eq.${encodeURIComponent(valid.row.ticket_id)}&user_id=eq.${encodeURIComponent(auth.user.id)}&status=in.(received,in_progress,waiting_candidate)&select=id&limit=1`);
    if(!found.ok)throw new Error('SUPPORT_TICKET_LOOKUP_FAILED');if(!(await found.json()).length)return json(404,{ok:false,error:'Ticket introuvable ou fermé.'},headers);
    const inserted=await supabaseRequest('support_ticket_messages',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({...valid.row,sender_id:auth.user.id,sender_role:'candidate'})});
    if(!inserted.ok){console.error('candidate-reply-support-ticket:',await inserted.text());throw new Error('SUPPORT_REPLY_INSERT_FAILED');}
    return json(201,{ok:true,message:'Votre réponse a été ajoutée au ticket.'},headers);
  }catch(error){console.error('candidate-reply-support-ticket:',error.message);return json(503,{ok:false,error:'Réponse non enregistrée.'},headers);}
}

Deno.serve(async (request:Request)=>{
 const body=request.method==="GET"||request.method==="HEAD"?"":await request.text();
 const event={httpMethod:request.method,headers:Object.fromEntries(request.headers.entries()),body};
 const result=await handler(event);
 return new Response(result.body??"",{status:result.statusCode??200,headers:result.headers??{}});
});
