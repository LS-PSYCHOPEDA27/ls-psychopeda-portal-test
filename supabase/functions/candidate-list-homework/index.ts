import {json,cors} from './_shared/payment-core.ts';
import {authenticateCandidate} from './_shared/candidate-auth.ts';
export async function handler(event){const headers=cors(event,'GET,OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);try{const a=await authenticateCandidate(event,{});if(!a.ok)return json(a.statusCode,{ok:false,error:a.error},headers);const base=(Deno.env.get("SUPABASE_URL")||"")?.replace(/\/$/,'');const key=(Deno.env.get("SUPABASE_PUBLISHABLE_KEY")||"")||(Deno.env.get("SUPABASE_ANON_KEY")||"");if(!base||!key)throw new Error('SUPABASE_PUBLIC_KEY_MISSING');const r=await fetch(`${base}/rest/v1/homework_assignments?select=id,title,instructions,subject,formation,assignment_type,due_at,created_at,homework_submissions(id,status,submission_text,feedback,submitted_at,returned_at)&is_published=eq.true&order=due_at.asc.nullslast,created_at.desc`,{headers:{apikey:key,Authorization:`Bearer ${a.token}`}});if(!r.ok){console.error('candidate-list-homework:',await r.text());throw new Error('HOMEWORK_LIST_FAILED');}return json(200,{ok:true,assignments:await r.json()},headers);}catch(e){console.error('candidate-list-homework:',e.message);return json(503,{ok:false,error:'Devoirs indisponibles.'},headers);}}

Deno.serve(async (request:Request)=>{
 const body=request.method==="GET"||request.method==="HEAD"?"":await request.text();
 const event={httpMethod:request.method,headers:Object.fromEntries(request.headers.entries()),body};
 const result=await handler(event);
 return new Response(result.body??"",{status:result.statusCode??200,headers:result.headers??{}});
});
