import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=(Deno.env.get("SUPABASE_URL")??"").replace(/\/$/,"");
function serverKey():string {
 const raw=Deno.env.get("SUPABASE_SECRET_KEYS");
 if(raw){try{const p=JSON.parse(raw);const v=p.default??Object.values(p)[0];if(typeof v==="string"&&v.length>20)return v;}catch{throw new Error("SUPABASE_SECRET_KEYS_INVALID_JSON");}}
 const legacy=Deno.env.get("SUPABASE_SECRET_KEY")||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(legacy)return legacy;
 throw new Error("SERVER_KEY_UNAVAILABLE");
}
const KEY=serverKey();
const ORIGINS=new Set(["https://ls-psychopeda27.github.io","http://localhost:4173","http://127.0.0.1:4173"]);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function headers(origin:string){return {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, apikey, Authorization","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,h:HeadersInit){return new Response(JSON.stringify(body),{status,headers:h});}
async function db(path:string,init:RequestInit={}){const h=new Headers(init.headers);h.set("apikey",KEY);h.set("Content-Type","application/json");if(!KEY.startsWith("sb_secret_"))h.set("Authorization",`Bearer ${KEY}`);return fetch(`${BASE}/rest/v1/${path}`,{...init,headers:h});}
async function authUser(token:string){const r=await fetch(`${BASE}/auth/v1/user`,{headers:{apikey:KEY,Authorization:`Bearer ${token}`}});if(!r.ok)return null;return await r.json();}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")??"";if(!ORIGINS.has(origin))return new Response("Origine non autorisée.",{status:403});
 const h=headers(origin);if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);
 try{
  if(!BASE.startsWith("https://"))throw new Error("PROJECT_URL_UNAVAILABLE");
  const token=(req.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return reply(401,{ok:false,error:"Session e-mail vérifiée requise."},h);
  const user=await authUser(token);
  if(!user?.id||!UUID.test(user.id)||!user.email_confirmed_at||typeof user.email!=="string")return reply(403,{ok:false,error:"Vérifiez votre adresse e-mail avant de poursuivre."},h);
  const email=user.email.trim().toLowerCase();
  const pr=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,role,roles,display_name&limit=1`);
  if(!pr.ok)throw new Error("PROFILE_LOOKUP_FAILED");
  const profile=(await pr.json())[0];
  if(profile&&!(Array.isArray(profile.roles)?profile.roles.includes("candidate"):profile.role==="candidate"))return reply(403,{ok:false,error:"Ce compte ne possède pas le rôle candidat."},h);
  if(profile?.email&&String(profile.email).trim().toLowerCase()!==email)return reply(409,{ok:false,error:"L’adresse e-mail du profil ne correspond pas au compte Auth."},h);
  if(!profile){
   // Un compte candidat ne peut être activé qu'après une demande d'inscription
   // réellement enregistrée avec la même adresse e-mail. Le paiement reste séparé.
   const registration=await db(`candidate_service_requests?email=eq.${encodeURIComponent(email)}&service_type=eq.registration&request_status=in.(received,in_review)&select=id&order=created_at.desc&limit=1`);
   if(!registration.ok)throw new Error("REGISTRATION_REQUEST_LOOKUP_FAILED");
   if((await registration.json()).length===0)return reply(403,{ok:false,error:"Aucune demande d’inscription préalable ne correspond à cette adresse e-mail. Envoyez d’abord votre demande d’inscription à la Direction."},h);
   const metadata=user.user_metadata||{};
   const displayName=String(metadata.full_name||metadata.display_name||"Candidat").trim().slice(0,160)||"Candidat";
   const created=await db("profiles",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({id:user.id,email,role:"candidate",roles:["candidate"],display_name:displayName,access_mode:"active"})});
   if(!created.ok){if(created.status===409){const retry=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id&limit=1`);if(!retry.ok||(await retry.json()).length===0)throw new Error("PROFILE_CREATE_FAILED");}else throw new Error("PROFILE_CREATE_FAILED");}
  }
  return reply(200,{ok:true,profile_created:!profile,message:"Compte candidat créé. Votre accès au portail est disponible. Les formations payantes et leurs ressources restent soumises à la vérification des paiements et à leur validation administrative."},h);
 }catch(e){console.error("activate-candidate-account",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Création du profil indisponible pour le moment. Réessayez plus tard."},h);}
});