import { json, cors, supabaseRequest } from './_shared/payment-core.ts';
import { authenticateCandidate } from './_shared/candidate-auth.ts';
export async function handler(event) {
  const headers=cors(event,'GET, OPTIONS'); if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  try {
    const auth=await authenticateCandidate(event,{}); if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const result=await supabaseRequest(`support_tickets?user_id=eq.${encodeURIComponent(auth.user.id)}&select=id,reference,category,subject,description,status,created_at,updated_at,resolved_at,support_ticket_messages(id,sender_role,message,created_at)&order=created_at.desc&limit=50`);
    if(!result.ok)throw new Error('SUPPORT_TICKET_LIST_FAILED');
    return json(200,{ok:true,tickets:await result.json()},headers);
  } catch(error){console.error('candidate-list-support-tickets:',error.message);return json(503,{ok:false,error:'Historique de l’assistance indisponible.'},headers);}
}

Deno.serve(async (request:Request)=>{
 const body=request.method==="GET"||request.method==="HEAD"?"":await request.text();
 const event={httpMethod:request.method,headers:Object.fromEntries(request.headers.entries()),body};
 const result=await handler(event);
 return new Response(result.body??"",{status:result.statusCode??200,headers:result.headers??{}});
});
