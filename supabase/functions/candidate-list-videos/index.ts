import { json, cors } from './_shared/payment-core.ts';
import { authenticateCandidate } from './_shared/candidate-auth.ts';
type CandidateEvent = { httpMethod: string; headers: Record<string,string>; body?: string };
export async function handler(event: CandidateEvent){
 const headers=cors(event,'GET,OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
 try{const auth=await authenticateCandidate(event);if(!auth.ok)return json(auth.statusCode??401,{ok:false,error:auth.error},headers);
  const base=(Deno.env.get("SUPABASE_URL")||"")?.replace(/\/$/,'');const publicKey=(Deno.env.get("SUPABASE_PUBLISHABLE_KEY")||"")||(Deno.env.get("SUPABASE_ANON_KEY")||"");if(!base||!publicKey)throw new Error('SUPABASE_PUBLIC_KEY_MISSING');
  const r=await fetch(`${base}/rest/v1/video_library?select=id,title,description,subject,formation,content_type,provider,playback_url,thumbnail_path,access_level,position&is_published=eq.true&order=position.asc`,{headers:{apikey:publicKey,Authorization:`Bearer ${auth.token}`}});
  if(!r.ok){console.error('candidate-list-videos:',await r.text());throw new Error('VIDEO_CATALOG_READ_FAILED');}
  return json(200,{ok:true,videos:await r.json()},headers);
 }catch(error){console.error('candidate-list-videos:',error instanceof Error ? error.message : String(error));return json(503,{ok:false,error:'Vidéothèque indisponible ou non configurée.'},headers);}
}

Deno.serve(async (request:Request)=>{
 const body=request.method==="GET"||request.method==="HEAD"?"":await request.text();
 const event={httpMethod:request.method,headers:Object.fromEntries(request.headers.entries()),body};
 const result=await handler(event);
 return new Response(result.body??"",{status:result.statusCode??200,headers:result.headers??{}});
});
