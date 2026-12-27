import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE = Deno.env.get("SUPABASE_URL") ?? "";
function serverKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) { try { const parsed = JSON.parse(raw); const v = parsed.default ?? Object.values(parsed)[0]; if (typeof v === "string" && v.length > 20) return v; } catch {} }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  throw new Error("SERVER_KEY_UNAVAILABLE");
}
const KEY = serverKey();
const ORIGINS = new Set(["https://ls-psychopeda27.github.io","http://localhost:4173","http://127.0.0.1:4173"]);
function headers(origin:string) { return {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, apikey, Authorization","Vary":"Origin"}; }
function reply(status:number, body:Record<string,unknown>, h:HeadersInit) { return new Response(JSON.stringify(body),{status,headers:h}); }
async function db(path:string, init:RequestInit={}) { const h=new Headers(init.headers); h.set("apikey",KEY); h.set("Content-Type","application/json"); if(!KEY.startsWith("sb_secret_")) h.set("Authorization",`Bearer ${KEY}`); return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers:h}); }
async function authUser(token:string) { const r=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:KEY,Authorization:`Bearer ${token}`}}); if(!r.ok) return null; return await r.json(); }
function normalizePhone(input:unknown) { const d=String(input??"").replace(/\D/g,""); const n=d.startsWith("225")?d.slice(3):d; if(!/^(01|05|07)\d{8}$/.test(n)) throw new Error("PHONE_INVALID"); return `+225${n}`; }
async function rateLimit(uid:string) { const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(`create_payment|${uid}|${KEY}`)); const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join(""); const r=await db("rpc/consume_payment_rate_limit",{method:"POST",body:JSON.stringify({p_scope:"create_payment",p_key_hash:hash,p_window_seconds:3600,p_limit:10})}); if(!r.ok) throw new Error("RATE_LIMIT_FAILED"); const j=await r.json(); const row=Array.isArray(j)?j[0]:j; return {allowed:row?.allowed===true,retry:Number(row?.retry_after_seconds||3600)}; }

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin")??"";if(!ORIGINS.has(origin))return new Response("Origine non autorisée.",{status:403});
 const h=headers(origin);if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);
 try{
  const raw=await req.text();if(new TextEncoder().encode(raw).length>4000)return reply(413,{ok:false,error:"Requête trop volumineuse."},h);
  let b:any;try{b=JSON.parse(raw||"{}")}catch{return reply(400,{ok:false,error:"Données invalides."},h)}
  const id=String(b.payment_id||"");const decision=String(b.decision||"");const reason=typeof b.reason==="string"?b.reason.trim().slice(0,500):"";
  if(!UUID.test(id)||!["confirmed","rejected"].includes(decision))return reply(400,{ok:false,error:"Identifiant ou décision invalide."},h);
  if(decision==="rejected"&&!reason)return reply(400,{ok:false,error:"Un motif est obligatoire pour rejeter un paiement."},h);
  const token=(req.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return reply(401,{ok:false,error:"Session administrateur requise."},h);
  const user=await authUser(token);if(!user?.id)return reply(401,{ok:false,error:"Session invalide."},h);
  const pr=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role,roles&limit=1`);if(!pr.ok)throw new Error("ADMIN_PROFILE_LOOKUP_FAILED");const profile=(await pr.json())[0];if(!(profile?.role==="admin"||(Array.isArray(profile?.roles)&&profile.roles.includes("finance_agent"))))return reply(403,{ok:false,error:"Droits de validation financière requis."},h);
  const result=await db("rpc/admin_verify_payment",{method:"POST",body:JSON.stringify({p_payment_id:id,p_decision:decision,p_reason:reason||null,p_admin_id:user.id})});
  if(!result.ok){const detail=await result.text();if(detail.includes("payment_already_decided"))return reply(409,{ok:false,error:"Ce paiement a déjà fait l’objet d’une décision."},h);if(detail.includes("payment_not_found"))return reply(404,{ok:false,error:"Paiement introuvable."},h);throw new Error("ADMIN_RPC_FAILED")}
  return reply(200,{ok:true,payment_id:id,status:decision,message:decision==="confirmed"?"Paiement enregistré comme confirmé. Les droits et l’inscription doivent encore être contrôlés selon les règles de scolarité.":"Paiement rejeté. Aucun accès supplémentaire n’est accordé."},h);
 }catch(e){console.error("admin-verify-payment",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Validation administrative indisponible."},h)}
});