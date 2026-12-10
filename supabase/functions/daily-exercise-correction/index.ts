import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(o:string){if(!ORIGINS.has(o))return null;return {"Access-Control-Allow-Origin":o,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(s:number,b:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(b),{status:s,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const h=new Headers(init.headers);h.set("apikey",SERVICE);h.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))h.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers:h});}
async function visitor(req:Request){
 const authorization=req.headers.get("authorization")??"";
 const token=authorization.toLowerCase().startsWith("bearer ")?authorization.slice(7).trim():"";
 if(!token)return {ok:false as const,status:401,error:"Connectez-vous avec votre adresse e-mail et votre mot de passe."};
 if(!PUBLIC)throw new Error("PUBLIC_CONFIG_MISSING");
 const base=BASE.endsWith("/")?BASE.slice(0,-1):BASE;
 const r=await fetch(`${base}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});
 if(!r.ok)return {ok:false as const,status:401,error:"Session invalide ou expirée."};
 const user=await r.json();
 if(!user?.id||!user.email_confirmed_at||typeof user.email!=="string")return {ok:false as const,status:403,error:"Une adresse e-mail vérifiée est requise."};
 const email=user.email.trim().toLowerCase();
 const secret=Deno.env.get("DAILY_EXERCISE_HMAC_SECRET")??"";
 if(secret.length<32)throw new Error("DAILY_EXERCISE_HMAC_SECRET_MISSING");
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(email));
 const hash=Array.from(new Uint8Array(sig),v=>v.toString(16).padStart(2,"0")).join("");
 const profileResponse=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,role,access_mode&limit=1`);
  if(!profileResponse.ok)throw new Error("PROFILE_LOOKUP_FAILED");
  const profile=(await profileResponse.json())[0];
  if(!profile||!['candidate','admin'].includes(profile.role)||profile.access_mode!=="active")return {ok:false as const,status:403,error:"Accès réservé aux comptes candidats actifs."};
  return {ok:true as const,user,email,visitorKeyHash:hash};
}

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const id=new URL(req.url).searchParams.get("exercise_id")??"";if(!id||id.length>120)return reply(400,{ok:false,error:"Exercice invalide."},h);try{const v=await visitor(req);if(!v.ok)return reply(v.status,{ok:false,error:v.error},h);const r=await db("rpc/get_daily_exercise_correction",{method:"POST",body:JSON.stringify({p_visitor_key_hash:v.visitorKeyHash,p_exercise_id:id})});if(!r.ok)throw new Error("CORRECTION_LOOKUP_FAILED");const state=await r.json();if(state.status==="no_submission")return reply(404,{ok:false,error:"Aucune réponse enregistrée pour cet exercice."},h);if(state.status==="locked")return reply(423,{ok:false,status:"locked",correction_available_at:state.correction_available_at,message:"La correction est encore différée."},h);const ex=await db(`daily_exercises?id=eq.${encodeURIComponent(id)}&select=options,explanation&limit=1`);if(!ex.ok)throw new Error("CORRECTION_CONTENT_LOOKUP_FAILED");const content=(await ex.json())[0];if(!content)return reply(404,{ok:false,error:"Correction indisponible."},h);return reply(200,{ok:true,status:"available",selected_index:state.selected_index,answer_index:state.answer_index,is_correct:state.is_correct,correct_answer:content.options[state.answer_index],explanation:content.explanation,submitted_at:state.submitted_at},h);}catch(e){console.error("daily-exercise-correction",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Correction indisponible."},h);}});
