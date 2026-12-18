import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE=Deno.env.get("SUPABASE_URL")??"";
function parseKey(raw:string|undefined):string {
 if(!raw)return "";
 try { const value=JSON.parse(raw); const key=value.default??Object.values(value)[0]; return typeof key==="string"?key:""; }
 catch { return ""; }
}
function serverKey():string {
 const key=parseKey(Deno.env.get("SUPABASE_SECRET_KEYS")) || Deno.env.get("SUPABASE_SECRET_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
 if(!key)throw new Error("SERVER_KEY_UNAVAILABLE");
 return key;
}
function publicKey():string {
 const key=parseKey(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")) || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY") || "";
 if(!key)throw new Error("PUBLIC_KEY_UNAVAILABLE");
 return key;
}
const KEY=serverKey();const PUBLIC=publicKey();const ORIGINS=new Set(["https://ls-psychopeda27.github.io","http://localhost:4173","http://127.0.0.1:4173"]);
function h(o:string){return {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":o,"Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type, apikey, Authorization","Vary":"Origin"}}
function out(s:number,b:Record<string,unknown>,headers:HeadersInit){return new Response(JSON.stringify(b),{status:s,headers})}
async function db(path:string){const headers:Record<string,string>={apikey:KEY,"Content-Type":"application/json"};if(!KEY.startsWith("sb_secret_"))headers.Authorization=`Bearer ${KEY}`;return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{headers})}
async function auth(token:string){const r=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});return r.ok?await r.json():null}
async function isAdmin(userId:string){const r=await db(`profiles?id=eq.${encodeURIComponent(userId)}&select=role,roles&limit=1`);if(!r.ok)throw new Error("ROLE_LOOKUP_FAILED");const profile=(await r.json())[0];return Array.isArray(profile?.roles)?profile.roles.includes("admin"):profile?.role==="admin";}
Deno.serve(async(req)=>{const origin=req.headers.get("origin")??"";if(!ORIGINS.has(origin))return new Response("Origine non autorisée.",{status:403});const headers=h(origin);if(req.method==="OPTIONS")return new Response(null,{status:204,headers});if(req.method!=="GET")return out(405,{ok:false,error:"Méthode non autorisée."},headers);
try{const token=(req.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return out(401,{ok:false,error:"Session candidat requise."},headers);const user=await auth(token);if(!user?.id||!user.email_confirmed_at||typeof user.email!=="string")return out(403,{ok:false,error:"Adresse e-mail vérifiée requise."},headers);const email=user.email.trim().toLowerCase();const pr=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,role,roles&limit=1`);if(!pr.ok)throw new Error("PROFILE_LOOKUP_FAILED");const profile=(await pr.json())[0];if(!profile||!(Array.isArray(profile.roles)?profile.roles.includes("candidate"):profile.role==="candidate"))return out(403,{ok:false,error:"Compte candidat requis."},headers);if(profile.email&&String(profile.email).trim().toLowerCase()!==email)return out(403,{ok:false,error:"Adresse e-mail du profil non concordante."},headers);const r=await db(`candidate_service_requests?email=eq.${encodeURIComponent(email)}&service_type=in.(registration,plan_cadenas,moteur_urgence,coffre_fort,premium_guide)&select=id,reference,service_type,expected_amount,request_status,payment_status,details,deliverable_status,deliverable_note,deliverable_document_id,delivered_at,created_at&order=created_at.desc&limit=50`);if(!r.ok)throw new Error("SERVICE_REQUEST_LOOKUP_FAILED");return out(200,{ok:true,requests:await r.json()},headers)}catch(e){console.error("candidate-list-service-requests",e instanceof Error?e.message:"UNKNOWN");return out(503,{ok:false,error:"Demandes de paiement indisponibles."},headers)}});