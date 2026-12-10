import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(o:string){if(!ORIGINS.has(o))return null;return {"Access-Control-Allow-Origin":o,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(s:number,b:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(b),{status:s,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const h=new Headers(init.headers);h.set("apikey",SERVICE);h.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))h.set("Authorization",\`Bearer \${SERVICE}\`);return fetch(\`\${BASE.replace(/\\/$/,"")}/rest/v1/\${path}\`,{...init,headers:h});}
async function admin(req:Request){const t=req.headers.get("authorization")?.match(/^Bearer\\s+(.+)$/i)?.[1];if(!t)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC)throw new Error("PUBLIC_CONFIG_MISSING");const w=await fetch(\`\${BASE.replace(/\\/$/,"")}/auth/v1/user\`,{headers:{apikey:PUBLIC,Authorization:\`Bearer \${t}\`}});if(!w.ok)return {ok:false as const,status:401,error:"Session invalide."};const u=await w.json();if(!u?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(\`profiles?id=eq.\${encodeURIComponent(u.id)}&select=role&limit=1\`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user:u};}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async(req:Request)=>{
  const h=cors(req.headers.get("origin")??"");
  if(!h)return new Response("Origine non autorisée.",{status:403});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});
  if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);
  let b:Record<string,unknown>;
  try{b=await req.json();}catch{return reply(400,{ok:false,error:"Données invalides."},h);}
  const id=String(b.submission_id??"");
  const feedback=String(b.feedback??"").trim().slice(0,5000);
  const gradeRaw=b.grade;
  const grade=gradeRaw===undefined||gradeRaw===null||gradeRaw===""?null:Number(gradeRaw);
  if(!UUID.test(id)||feedback.length<5)return reply(400,{ok:false,error:"Identifiant ou retour pédagogique invalide."},h);
  if(grade!==null&&(!Number.isFinite(grade)||grade<0||grade>20))return reply(400,{ok:false,error:"La note doit être comprise entre 0 et 20."},h);
  try{
    const a=await admin(req);
    if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);
    const patch:Record<string,unknown>={feedback,status:"returned",returned_at:new Date().toISOString()};
    if(grade!==null)patch.grade=grade;
    const r=await db(\`homework_submissions?id=eq.\${encodeURIComponent(id)}\`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(patch)});
    if(!r.ok)throw new Error("HOMEWORK_RETURN_FAILED");
    const rows=await r.json();
    if(!rows.length)return reply(404,{ok:false,error:"Remise introuvable."},h);
    const audit=await db("admin_audit_log",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({table_name:"homework_submissions",record_id:id,action:"feedback_returned",actor_user_id:a.user.id,new_data:{status:"returned",feedback,grade}})});
    if(!audit.ok)throw new Error("HOMEWORK_AUDIT_FAILED");
    return reply(200,{ok:true,message:"Retour pédagogique enregistré.",submission:rows[0]},h);
  }catch(e){
    console.error("admin-return-homework",e instanceof Error?e.message:"UNKNOWN");
    return reply(503,{ok:false,error:"Retour pédagogique non enregistré."},h);
  }
});