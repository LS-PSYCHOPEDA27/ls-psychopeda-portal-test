import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,headers:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...headers}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization","Bearer "+SERVICE);return fetch(BASE.replace(/\/$/,"")+"/rest/v1/"+path,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC)throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(BASE.replace(/\/$/,"")+"/auth/v1/user",{headers:{apikey:PUBLIC,Authorization:"Bearer "+token}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const profile=await db("profiles?id=eq."+encodeURIComponent(user.id)+"&select=role&limit=1");if(!profile.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await profile.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async(req:Request)=>{
  const headers=cors(req.headers.get("origin")??"");
  if(!headers)return new Response("Origine non autorisée.",{status:403});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},headers);
  let body:Record<string,unknown>;
  try{body=await req.json();}catch{return reply(400,{ok:false,error:"Données invalides."},headers);}
  const id=String(body.submission_id??"");
  const feedback=String(body.feedback??"").trim().slice(0,5000);
  const gradeRaw=body.grade;
  const grade=gradeRaw===undefined||gradeRaw===null||gradeRaw===""?null:Number(gradeRaw);
  if(!UUID.test(id)||feedback.length<5)return reply(400,{ok:false,error:"Identifiant ou retour pédagogique invalide."},headers);
  if(grade!==null&&(!Number.isFinite(grade)||grade<0||grade>20))return reply(400,{ok:false,error:"La note doit être comprise entre 0 et 20."},headers);
  try{
    const auth=await admin(req);
    if(!auth.ok)return reply(auth.status,{ok:false,error:auth.error},headers);
    const patch:Record<string,unknown>={feedback,status:"returned",returned_at:new Date().toISOString()};
    if(grade!==null)patch.grade=grade;
    const updated=await db("homework_submissions?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(patch)});
    if(!updated.ok)throw new Error("HOMEWORK_RETURN_FAILED");
    const rows=await updated.json();
    if(!rows.length)return reply(404,{ok:false,error:"Remise introuvable."},headers);
    const audit=await db("admin_audit_log",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({table_name:"homework_submissions",record_id:id,action:"feedback_returned",actor_user_id:auth.user.id,new_data:{status:"returned",feedback,grade}})});
    if(!audit.ok)throw new Error("HOMEWORK_AUDIT_FAILED");
    return reply(200,{ok:true,message:"Retour pédagogique enregistré.",submission:rows[0]},headers);
  }catch(error){
    console.error("admin-return-homework",error instanceof Error?error.message:"UNKNOWN");
    return reply(503,{ok:false,error:"Retour pédagogique non enregistré."},headers);
  }
});