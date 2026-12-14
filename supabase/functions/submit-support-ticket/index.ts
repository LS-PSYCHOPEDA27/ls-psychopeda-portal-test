
import { json, cors, supabaseRequest } from './_shared/payment-core.ts';
import { rateLimit } from './_shared/payment-guards.ts';
import { authenticateCandidate } from './_shared/candidate-auth.ts';
import { validateSupportTicket } from './_shared/support-ticket-contract.ts';
const reference = () => { const b=crypto.getRandomValues(new Uint8Array(4)); return `LST-${Date.now().toString(36).toUpperCase()}-${[...b].map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()}`; };
export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS');
  if (!headers) return json(403, { ok:false, error:'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode:204, headers, body:'' };
  if (event.httpMethod !== 'POST') return json(405, { ok:false, error:'Méthode non autorisée.' }, headers);
  if (new TextEncoder().encode(event.body || '').length > 7000) return json(413, { ok:false, error:'Demande trop volumineuse.' }, headers);
  let input; try { input = JSON.parse(event.body || '{}'); } catch { return json(400,{ok:false,error:'Données invalides.'},headers); }
  const valid = validateSupportTicket(input); if (!valid.ok) return json(400,{ok:false,error:valid.error},headers);
  try {
    const auth = await authenticateCandidate(event);
    if (!auth.ok) return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const limit = await rateLimit('support-ticket', auth.user.id, 5, 86400);
    if (!limit.allowed) return json(429,{ok:false,error:'Limite quotidienne de demandes atteinte. Répondez à un ticket existant ou contactez la Direction.'},{...headers,'Retry-After':String(limit.retryAfter)});
    const row = { ...valid.row, user_id:auth.user.id, reference:reference() };
    const inserted = await supabaseRequest('support_tickets',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(row)});
    if (!inserted.ok) { console.error('submit-support-ticket insert:',await inserted.text()); throw new Error('SUPPORT_TICKET_INSERT_FAILED'); }
    const ticket = (await inserted.json())[0];
    if (!ticket?.id) throw new Error('SUPPORT_TICKET_ID_MISSING');
    return json(201,{ok:true,ticket:{id:ticket.id,reference:ticket.reference,status:ticket.status},message:'Votre demande a été enregistrée.'},headers);
  } catch(error) { console.error('submit-support-ticket:',error.message); return json(503,{ok:false,error:'Assistance temporairement indisponible. Réessayez plus tard.'},headers); }
}

Deno.serve(async (request:Request)=>{
 const body=request.method==="GET"||request.method==="HEAD"?"":await request.text();
 const event={httpMethod:request.method,headers:Object.fromEntries(request.headers.entries()),body};
 const result=await handler(event);
 return new Response(result.body??"",{status:result.statusCode??200,headers:result.headers??{}});
});
