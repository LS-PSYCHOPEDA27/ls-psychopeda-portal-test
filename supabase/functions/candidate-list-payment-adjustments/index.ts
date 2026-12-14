import {json,cors,supabaseRequest} from './_shared/payment-core.ts';import {authenticateCandidate} from './_shared/candidate-auth.ts';
export async function handler(event){const headers=cors(event,'GET,OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);try{const a=await authenticateCandidate(event,{});if(!a.ok)return json(a.statusCode,{ok:false,error:a.error},headers);const r=await supabaseRequest(`payment_adjustment_requests?requested_by=eq.${encodeURIComponent(a.user.id)}&select=id,adjustment_type,amount,reason,status,decision_note,resolution_reference,created_at,decided_at,payments(reference,amount,status,payment_type)&order=created_at.desc&limit=100`);if(!r.ok)throw new Error('CANDIDATE_ADJUSTMENT_LIST_FAILED');return json(200,{ok:true,requests:await r.json()},headers);}catch(e){console.error('candidate-list-payment-adjustments:',e.message);return json(503,{ok:false,error:'Historique des demandes de réexamen indisponible.'},headers);}}

Deno.serve(async (request:Request)=>{
 const body=request.method==="GET"||request.method==="HEAD"?"":await request.text();
 const event={httpMethod:request.method,headers:Object.fromEntries(request.headers.entries()),body};
 const result=await handler(event);
 return new Response(result.body??"",{status:result.statusCode??200,headers:result.headers??{}});
});
