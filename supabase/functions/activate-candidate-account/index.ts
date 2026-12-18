import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE=(Deno.env.get("SUPABASE_URL")??"").replace(/\/$/,"");
function serverKey():string{
  const raw=Deno.env.get("SUPABASE_SECRET_KEYS");
  if(raw){try{const p=JSON.parse(raw);const v=p.default??Object.values(p)[0];if(typeof v==="string"&&v.length>20)return v;}catch{}}
  const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(legacy)return legacy;
  throw new Error("SERVER_KEY_UNAVAILABLE");
}
const KEY=serverKey();
const ORIGINS=new Set(["https://ls-psychopeda27.github.io","http://localhost:4173","http://127.0.0.1:4173"]);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function headers(origin:string){return {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, apikey, Authorization, x-client-info","Vary":"Origin"};}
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
  if(!user?.id||!UUID.test(user.id)||!user.email_confirmed_at||typeof user.email!=="string")return reply(403,{ok:false,error:"Vérifiez votre adresse e-mail avant d’activer le compte."},h);
  const email=user.email.trim().toLowerCase();
  const pr=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,role,roles,concours,display_name,phone&limit=1`);
  if(!pr.ok)throw new Error("PROFILE_LOOKUP_FAILED");
  const profile=(await pr.json())[0];
  if(profile&&!(Array.isArray(profile.roles)?profile.roles.includes("candidate"):profile.role==="candidate"))return reply(403,{ok:false,error:"Ce compte ne possède pas le rôle candidat."},h);
  if(profile?.email&&String(profile.email).toLowerCase()!==email)return reply(409,{ok:false,error:"L’adresse e-mail du profil ne correspond pas au compte Auth."},h);
  const rr=await db(`candidate_service_requests?service_type=eq.registration&email=eq.${encodeURIComponent(email)}&request_status=in.(received,in_review,completed)&select=id,full_name,phone,pathway,target_exam,created_at&order=created_at.desc&limit=1`);
  if(!rr.ok)throw new Error("PREREGISTRATION_LOOKUP_FAILED");
  const pre=(await rr.json())[0];
  if(!pre)return reply(403,{ok:false,error:"Aucune demande d’inscription préalable ne correspond à cette adresse e-mail. Déposez d’abord le formulaire public d’inscription avec cette même adresse ou contactez la Direction."},h);
  // La même valeur de formation est utilisée dans le profil et dans l'inscription
  // afin d'éviter un écart entre le parcours déclaré et les règles RLS des cours.
  const formation=String(pre.target_exam||pre.pathway||"Formation à confirmer").trim().slice(0,160);
  if(!profile){
   const ins=await db("profiles",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({id:user.id,email,role:"candidate",roles:["candidate"],display_name:pre.full_name,phone:pre.phone??null,concours:formation,access_mode:"active"})});
   if(!ins.ok)throw new Error("PROFILE_CREATE_FAILED");
  }else{
   const patch:Record<string,unknown>={};
   if(!profile.email)patch.email=email;
   if((!profile.concours||!String(profile.concours).trim())&&formation!=="Formation à confirmer")patch.concours=formation;
   if((!profile.display_name||!String(profile.display_name).trim())&&pre.full_name)patch.display_name=pre.full_name;
   if((!profile.phone||!String(profile.phone).trim())&&pre.phone)patch.phone=pre.phone;
   if(Object.keys(patch).length){
    const updated=await db(`profiles?id=eq.${encodeURIComponent(user.id)}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify(patch)});
    if(!updated.ok)throw new Error("PROFILE_UPDATE_FAILED");
   }
  }
  const ir=await db(`inscriptions?user_id=eq.${encodeURIComponent(user.id)}&formation=eq.${encodeURIComponent(formation)}&select=id,status&limit=1`);
  if(!ir.ok)throw new Error("INSCRIPTION_LOOKUP_FAILED");
  let inscription=(await ir.json())[0];
  if(!inscription){
   const created=await db("inscriptions",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({user_id:user.id,formation,status:"pending"})});
   if(!created.ok)throw new Error("INSCRIPTION_CREATE_FAILED");
   inscription=(await created.json())[0];
  }
  return reply(200,{ok:true,profile_created:!profile,inscription_status:inscription?.status||"pending",message:"Adresse e-mail vérifiée et compte candidat activé. Le dossier reste soumis à la validation administrative ; aucun cours ni accès payant n’est débloqué à cette étape."},h);
 }catch(e){console.error("activate-candidate-account",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Activation indisponible pour le moment. Contactez la Direction."},h);}
});
