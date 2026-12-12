# Sources Edge Functions — administration et routage candidat

Projet TEST `efwkgksgpcwjcjbzwtia`. Export en lecture seule du 12 décembre 2026. Ne pas déployer directement depuis ce document.

## admin-list-service-requests (version 3; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE=Deno.env.get("SUPABASE_URL")??"";
function serverKey():string{const raw=Deno.env.get("SUPABASE_SECRET_KEYS");if(raw){try{const p=JSON.parse(raw);const v=p.default??Object.values(p)[0];if(typeof v==="string"&&v.length>20)return v}catch{}}const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(legacy)return legacy;throw new Error("SERVER_KEY_UNAVAILABLE")}
const KEY=serverKey();const ORIGINS=new Set(["https://ls-psychopeda27.github.io","http://localhost:4173","http://127.0.0.1:4173"]);
function h(o:string){return {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":o,"Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type, apikey, Authorization","Vary":"Origin"}}
function out(s:number,b:Record<string,unknown>,headers:HeadersInit){return new Response(JSON.stringify(b),{status:s,headers})}
async function db(path:string){const headers:Record<string,string>={apikey:KEY,"Content-Type":"application/json"};if(!KEY.startsWith("sb_secret_"))headers.Authorization=`Bearer ${KEY}`;return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{headers})}
async function auth(token:string){const r=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:KEY,Authorization:`Bearer ${token}`}});return r.ok?await r.json():null}
async function isAdmin(userId:string){const r=await db(`profiles?id=eq.${encodeURIComponent(userId)}&select=role&limit=1`);if(!r.ok)throw new Error("ROLE_LOOKUP_FAILED");return (await r.json())[0]?.role==="admin"}
function phone(v:unknown){const d=String(v??"").replace(/\D/g,"");const n=d.startsWith("225")?d.slice(3):d;if(!/^(01|05|07)\d{8}$/.test(n))throw new Error("PHONE_INVALID");return `+225${n}`}

Deno.serve(async(req)=>{const origin=req.headers.get("origin")??"";if(!ORIGINS.has(origin))return new Response("Origine non autorisée.",{status:403});const headers=h(origin);if(req.method==="OPTIONS")return new Response(null,{status:204,headers});if(req.method!=="GET")return out(405,{ok:false,error:"Méthode non autorisée."},headers);
try{const token=(req.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return out(401,{ok:false,error:"Session administrateur requise."},headers);const user=await auth(token);if(!user?.id)return out(401,{ok:false,error:"Session invalide."},headers);if(!await isAdmin(user.id))return out(403,{ok:false,error:"Droits administrateur requis."},headers);const r=await db("candidate_service_requests?select=id,reference,service_type,full_name,phone,email,pathway,target_exam,expected_amount,details,request_status,payment_status,lead_source_first,lead_source_last,utm_source,utm_medium,utm_campaign,campaign_code,deliverable_status,deliverable_note,delivered_at,created_at&order=created_at.desc&limit=1000");if(!r.ok)throw new Error("SERVICE_REQUEST_LIST_FAILED");return out(200,{ok:true,requests:await r.json()},headers)}catch(e){console.error("admin-list-service-requests",e instanceof Error?e.message:"UNKNOWN");return out(503,{ok:false,error:"Demandes de service indisponibles."},headers)}});
```

---

## admin-update-service-request (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC||!BASE.startsWith("https://"))throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>3000)return reply(413,{ok:false,error:"Requête trop volumineuse."},h);let b:Record<string,unknown>;try{b=JSON.parse(raw||"{}");}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const id=String(b.request_id??""),status=String(b.request_status??""),note=String(b.deliverable_note??"").trim().slice(0,5000);if(!UUID.test(id)||!["in_review","completed","cancelled"].includes(status))return reply(400,{ok:false,error:"Identifiant ou statut invalide."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const completing=status==="completed";if(completing&&note.length<5)return reply(400,{ok:false,error:"Décrivez le livrable effectivement remis au candidat (minimum 5 caractères)."},h);const rpc=completing?"rpc/admin_complete_service_request_with_deliverable":"rpc/admin_update_candidate_service_request";const args=completing?{p_request_id:id,p_deliverable_note:note,p_document_id:null,p_admin_id:a.user.id}:{p_request_id:id,p_request_status:status,p_admin_id:a.user.id};const r=await db(rpc,{method:"POST",body:JSON.stringify(args)});if(!r.ok){const detail=await r.text();if(detail.includes("service_request_not_found"))return reply(404,{ok:false,error:"Demande introuvable."},h);if(detail.includes("service_request_already_closed"))return reply(409,{ok:false,error:"Cette demande est déjà clôturée."},h);if(detail.includes("deliverable_required"))return reply(400,{ok:false,error:"Un livrable doit être enregistré avant la clôture."},h);if(detail.includes("service_payment_or_free_slot_required"))return reply(409,{ok:false,error:"Paiement confirmé ou place gratuite Moteur d’urgence attribuée requis avant la clôture."},h);throw new Error("SERVICE_REQUEST_UPDATE_FAILED");}return reply(200,{ok:true,request_id:id,request_status:status,...(completing?{deliverable_status:"delivered"}:{})},h);}catch(e){console.error("admin-update-service-request",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Mise à jour de la demande indisponible."},h);}});

```

---

## admin-list-diagnostic-requests (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"";
const SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC||!BASE.startsWith("https://"))throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");const rows=await p.json();if(rows[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}

Deno.serve(async(req:Request)=>{const origin=req.headers.get("origin")??"";const h=cors(origin);if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("diagnostic_requests?select=id,user_id,reference,full_name,diploma,phone,target_exam,priority,details,service_amount,payment_status,request_status,payment_rejection_reason,admin_note,deliverable_status,deliverable_note,delivered_at,created_at&order=created_at.desc&limit=200");if(!r.ok)throw new Error("ADMIN_DIAGNOSTIC_LIST_FAILED");return reply(200,{ok:true,requests:await r.json()},h);}catch(e){console.error("admin-list-diagnostic-requests",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"File des demandes d’Auscultation indisponible."},h);}});

```

---

## admin-update-diagnostic-request (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"";
const SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC||!BASE.startsWith("https://"))throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");const rows=await p.json();if(rows[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async(req:Request)=>{const origin=req.headers.get("origin")??"";const h=cors(origin);if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>3000)return reply(413,{ok:false,error:"Requête trop volumineuse."},h);let b:Record<string,unknown>;try{b=JSON.parse(raw||"{}");}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const id=String(b.diagnostic_request_id??""),status=String(b.request_status??""),note=String(b.admin_note??"").trim().slice(0,1000),deliverable=String(b.deliverable_note??"").trim().slice(0,5000);if(!UUID.test(id)||!["received","in_review","completed","cancelled"].includes(status))return reply(400,{ok:false,error:"Identifiant ou statut invalide."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);let r:Response;if(status==="completed"){if(deliverable.length<5)return reply(400,{ok:false,error:"Décrivez le livrable Auscultation effectivement remis au candidat."},h);r=await db("rpc/admin_complete_diagnostic_with_deliverable",{method:"POST",body:JSON.stringify({p_diagnostic_request_id:id,p_deliverable_note:deliverable,p_admin_id:a.user.id})});}else{r=await db("rpc/admin_update_diagnostic_request",{method:"POST",body:JSON.stringify({p_diagnostic_request_id:id,p_request_status:status,p_admin_note:note,p_admin_id:a.user.id})});}if(!r.ok){const detail=await r.text();if(detail.includes("diagnostic_payment_required"))return reply(409,{ok:false,error:"Paiement confirmé requis avant la remise du livrable."},h);if(detail.includes("diagnostic_request_already_closed"))return reply(409,{ok:false,error:"Cette demande est déjà clôturée."},h);throw new Error("ADMIN_DIAGNOSTIC_UPDATE_FAILED");}return reply(200,{ok:true,message:status==="completed"?"Auscultation clôturée après enregistrement du livrable remis.":"Demande d’Auscultation mise à jour."},h);}catch(e){console.error("admin-update-diagnostic-request",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Mise à jour de la demande impossible. Vérifiez la migration."},h);}});

```

---

## admin-list-payments (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE=Deno.env.get("SUPABASE_URL")??"";
function serverKey():string{const raw=Deno.env.get("SUPABASE_SECRET_KEYS");if(raw){try{const p=JSON.parse(raw);const v=p.default??Object.values(p)[0];if(typeof v==="string"&&v.length>20)return v}catch{}}const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(legacy)return legacy;throw new Error("SERVER_KEY_UNAVAILABLE")}
const KEY=serverKey();const ORIGINS=new Set(["https://ls-psychopeda27.github.io","http://localhost:4173","http://127.0.0.1:4173"]);
function h(o:string){return {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":o,"Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type, apikey, Authorization","Vary":"Origin"}}
function out(s:number,b:Record<string,unknown>,headers:HeadersInit){return new Response(JSON.stringify(b),{status:s,headers})}
async function db(path:string){const headers:Record<string,string>={apikey:KEY,"Content-Type":"application/json"};if(!KEY.startsWith("sb_secret_"))headers.Authorization=`Bearer ${KEY}`;return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{headers})}
async function auth(token:string){const r=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:KEY,Authorization:`Bearer ${token}`}});return r.ok?await r.json():null}
async function isAdmin(userId:string){const r=await db(`profiles?id=eq.${encodeURIComponent(userId)}&select=role&limit=1`);if(!r.ok)throw new Error("ROLE_LOOKUP_FAILED");return (await r.json())[0]?.role==="admin"}
function phone(v:unknown){const d=String(v??"").replace(/\D/g,"");const n=d.startsWith("225")?d.slice(3):d;if(!/^(01|05|07)\d{8}$/.test(n))throw new Error("PHONE_INVALID");return `+225${n}`}

Deno.serve(async(req)=>{const origin=req.headers.get("origin")??"";if(!ORIGINS.has(origin))return new Response("Origine non autorisée.",{status:403});const headers=h(origin);if(req.method==="OPTIONS")return new Response(null,{status:204,headers});if(req.method!=="GET")return out(405,{ok:false,error:"Méthode non autorisée."},headers);
try{const token=(req.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return out(401,{ok:false,error:"Session administrateur requise."},headers);const user=await auth(token);if(!user?.id)return out(401,{ok:false,error:"Session invalide."},headers);if(!await isAdmin(user.id))return out(403,{ok:false,error:"Droits administrateur requis."},headers);
const r=await db("payments?status=eq.pending&select=id,user_id,amount,method,reference,status,payment_type,service_code,service_label,service_request_id,inscription_id,diagnostic_request_id,proof_path,submitted_at,created_at&order=submitted_at.asc&limit=100");if(!r.ok)throw new Error("PAYMENT_LIST_FAILED");const payments=await r.json();const ids=[...new Set(payments.map((x:any)=>x.user_id).filter(Boolean))];let profiles:any[]=[];if(ids.length){const q=ids.map((x:string)=>`"${x}"`).join(",");const p=await db(`profiles?id=in.(${encodeURIComponent(q)})&select=id,display_name,phone`);if(!p.ok)throw new Error("PROFILE_LIST_FAILED");profiles=await p.json()}const pmap=new Map(profiles.map(x=>[x.id,x]));const insIds=[...new Set(payments.map((x:any)=>x.inscription_id).filter(Boolean))];let ins:any[]=[];if(insIds.length){const q=insIds.map((x:string)=>`"${x}"`).join(",");const z=await db(`inscriptions?id=in.(${encodeURIComponent(q)})&select=id,formation,status`);if(!z.ok)throw new Error("INSCRIPTION_LIST_FAILED");ins=await z.json()}const imap=new Map(ins.map(x=>[x.id,x]));const diagIds=[...new Set(payments.map((x:any)=>x.diagnostic_request_id).filter(Boolean))];let diags:any[]=[];if(diagIds.length){const q=diagIds.map((x:string)=>`"${x}"`).join(",");const z=await db(`diagnostic_requests?id=in.(${encodeURIComponent(q)})&select=id,reference,full_name,diploma,target_exam,priority,details,request_status,payment_status`);if(!z.ok)throw new Error("DIAGNOSTIC_LIST_FAILED");diags=await z.json()}const dmap=new Map(diags.map(x=>[x.id,x]));const labels:any={inscription:"Inscription",tuition:"Scolarité",scolarite:"Scolarité",auscultation:"Auscultation",coffre_fort:"Coffre-fort",guides_premium:"Guides Premium"};const enriched=payments.map((x:any)=>{const p:any=pmap.get(x.user_id)||{};const i:any=imap.get(x.inscription_id)||{};return {...x,service_label:x.service_label||labels[x.payment_type]||"Service complémentaire",candidate_name:p.display_name||"Candidat",candidate_phone:p.phone||"",formation:i.formation||null,inscription_status:i.status||null,diagnostic_request:dmap.get(x.diagnostic_request_id)||null}});return out(200,{ok:true,payments:enriched},headers)
}catch(e){console.error("admin-list-payments",e instanceof Error?e.message:"UNKNOWN");return out(503,{ok:false,error:"Liste des paiements indisponible."},headers)}});
```

---

## admin-verify-payment (version 2; verify_jwt=false)

### index.ts

```ts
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
  const pr=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);if(!pr.ok)throw new Error("ADMIN_PROFILE_LOOKUP_FAILED");if((await pr.json())[0]?.role!=="admin")return reply(403,{ok:false,error:"Droits administrateur requis."},h);
  const result=await db("rpc/admin_verify_payment",{method:"POST",body:JSON.stringify({p_payment_id:id,p_decision:decision,p_reason:reason||null,p_admin_id:user.id})});
  if(!result.ok){const detail=await result.text();if(detail.includes("payment_already_decided"))return reply(409,{ok:false,error:"Ce paiement a déjà fait l’objet d’une décision."},h);if(detail.includes("payment_not_found"))return reply(404,{ok:false,error:"Paiement introuvable."},h);throw new Error("ADMIN_RPC_FAILED")}
  return reply(200,{ok:true,payment_id:id,status:decision,message:decision==="confirmed"?"Paiement enregistré comme confirmé. Les droits et l’inscription doivent encore être contrôlés selon les règles de scolarité.":"Paiement rejeté. Aucun accès supplémentaire n’est accordé."},h);
 }catch(e){console.error("admin-verify-payment",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Validation administrative indisponible."},h)}
});
```

---

## admin-list-inscriptions (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE=Deno.env.get("SUPABASE_URL")??"";
function serverKey():string{const raw=Deno.env.get("SUPABASE_SECRET_KEYS");if(raw){try{const p=JSON.parse(raw);const v=p.default??Object.values(p)[0];if(typeof v==="string"&&v.length>20)return v}catch{}}const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(legacy)return legacy;throw new Error("SERVER_KEY_UNAVAILABLE")}
const KEY=serverKey();const ORIGINS=new Set(["https://ls-psychopeda27.github.io","http://localhost:4173","http://127.0.0.1:4173"]);
function headers(o:string,methods:string){return {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":o,"Access-Control-Allow-Methods":methods,"Access-Control-Allow-Headers":"Content-Type, apikey, Authorization","Vary":"Origin"}}
function out(s:number,b:Record<string,unknown>,h:HeadersInit){return new Response(JSON.stringify(b),{status:s,headers:h})}
async function db(path:string,init:RequestInit={}){const h=new Headers(init.headers);h.set("apikey",KEY);h.set("Content-Type","application/json");if(!KEY.startsWith("sb_secret_"))h.set("Authorization",`Bearer ${KEY}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers:h})}
async function auth(token:string){const r=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:KEY,Authorization:`Bearer ${token}`}});return r.ok?await r.json():null}
async function admin(uid:string){const r=await db(`profiles?id=eq.${encodeURIComponent(uid)}&select=role&limit=1`);if(!r.ok)throw new Error("ROLE_LOOKUP_FAILED");return (await r.json())[0]?.role==="admin"}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async(req)=>{const origin=req.headers.get("origin")??"";if(!ORIGINS.has(origin))return new Response("Origine non autorisée.",{status:403});const h=headers(origin,"GET, OPTIONS");if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return out(405,{ok:false,error:"Méthode non autorisée."},h);
try{const token=(req.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return out(401,{ok:false,error:"Session administrateur requise."},h);const user=await auth(token);if(!user?.id)return out(401,{ok:false,error:"Session invalide."},h);if(!await admin(user.id))return out(403,{ok:false,error:"Droits administrateur requis."},h);
const r=await db("inscriptions?select=id,user_id,formation,status,approved_by,approved_at,admin_note,tuition_due,registration_fee,created_at,updated_at&order=created_at.desc&limit=100");if(!r.ok)throw new Error("INSCRIPTION_LIST_FAILED");const inscriptions=await r.json();const ids=[...new Set(inscriptions.map((x:any)=>x.user_id).filter(Boolean))];let profiles:any[]=[];if(ids.length){const list=ids.map((x:string)=>`"${x}"`).join(",");const p=await db(`profiles?id=in.(${encodeURIComponent(list)})&select=id,display_name,phone`);if(!p.ok)throw new Error("PROFILE_LOOKUP_FAILED");profiles=await p.json()}const map=new Map(profiles.map(x=>[x.id,x]));return out(200,{ok:true,inscriptions:inscriptions.map((x:any)=>({...x,candidate_name:map.get(x.user_id)?.display_name||"Candidat",candidate_phone:map.get(x.user_id)?.phone||""}))},h)
}catch(e){console.error("admin-list-inscriptions",e instanceof Error?e.message:"UNKNOWN");return out(503,{ok:false,error:"Liste des inscriptions indisponible."},h)}});
```

---

## admin-update-inscription (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE=Deno.env.get("SUPABASE_URL")??"";
function serverKey():string{const raw=Deno.env.get("SUPABASE_SECRET_KEYS");if(raw){try{const p=JSON.parse(raw);const v=p.default??Object.values(p)[0];if(typeof v==="string"&&v.length>20)return v}catch{}}const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(legacy)return legacy;throw new Error("SERVER_KEY_UNAVAILABLE")}
const KEY=serverKey();const ORIGINS=new Set(["https://ls-psychopeda27.github.io","http://localhost:4173","http://127.0.0.1:4173"]);
function headers(o:string,methods:string){return {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":o,"Access-Control-Allow-Methods":methods,"Access-Control-Allow-Headers":"Content-Type, apikey, Authorization","Vary":"Origin"}}
function out(s:number,b:Record<string,unknown>,h:HeadersInit){return new Response(JSON.stringify(b),{status:s,headers:h})}
async function db(path:string,init:RequestInit={}){const h=new Headers(init.headers);h.set("apikey",KEY);h.set("Content-Type","application/json");if(!KEY.startsWith("sb_secret_"))h.set("Authorization",`Bearer ${KEY}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers:h})}
async function auth(token:string){const r=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:KEY,Authorization:`Bearer ${token}`}});return r.ok?await r.json():null}
async function admin(uid:string){const r=await db(`profiles?id=eq.${encodeURIComponent(uid)}&select=role&limit=1`);if(!r.ok)throw new Error("ROLE_LOOKUP_FAILED");return (await r.json())[0]?.role==="admin"}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async(req)=>{const origin=req.headers.get("origin")??"";if(!ORIGINS.has(origin))return new Response("Origine non autorisée.",{status:403});const h=headers(origin,"POST, OPTIONS");if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return out(405,{ok:false,error:"Méthode non autorisée."},h);
try{const raw=await req.text();if(new TextEncoder().encode(raw).length>4000)return out(413,{ok:false,error:"Requête trop volumineuse."},h);let b:any;try{b=JSON.parse(raw||"{}")}catch{return out(400,{ok:false,error:"Données invalides."},h)}const id=String(b.inscription_id||""),status=String(b.status||""),note=typeof b.note==="string"?b.note.trim().slice(0,500):"",tuition=b.tuition_due==null?null:Number(b.tuition_due),fee=b.registration_fee==null?2000:Number(b.registration_fee);if(!UUID.test(id)||!["approved","rejected","pending"].includes(status)||(status==="approved"&&(!Number.isSafeInteger(tuition)||tuition<=0||!Number.isSafeInteger(fee)||fee<0)))return out(400,{ok:false,error:"Identifiant, statut ou montant de formation invalide."},h);
const token=(req.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return out(401,{ok:false,error:"Session administrateur requise."},h);const user=await auth(token);if(!user?.id)return out(401,{ok:false,error:"Session invalide."},h);if(!await admin(user.id))return out(403,{ok:false,error:"Droits administrateur requis."},h);
const r=await db("rpc/admin_update_candidate_inscription",{method:"POST",body:JSON.stringify({p_inscription_id:id,p_status:status,p_admin_note:note,p_tuition_due:tuition,p_registration_fee:fee,p_admin_id:user.id})});if(!r.ok){const detail=await r.text();if(detail.includes("inscription_not_found"))return out(404,{ok:false,error:"Inscription introuvable."},h);if(detail.includes("admin_required"))return out(403,{ok:false,error:"Droits administrateur requis."},h);throw new Error("INSCRIPTION_UPDATE_FAILED")}return out(200,{ok:true,inscription_id:id,status},h)
}catch(e){console.error("admin-update-inscription",e instanceof Error?e.message:"UNKNOWN");return out(503,{ok:false,error:"Décision sur l’inscription indisponible."},h)}});
```

---

## admin-dashboard-metrics (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(o:string){if(!ORIGINS.has(o))return null;return {"Access-Control-Allow-Origin":o,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(s:number,b:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(b),{status:s,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const h=new Headers(init.headers);h.set("apikey",SERVICE);h.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))h.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers:h});}
async function admin(req:Request){const t=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!t)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC)throw new Error("PUBLIC_CONFIG_MISSING");const w=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${t}`}});if(!w.ok)return {ok:false as const,status:401,error:"Session invalide."};const u=await w.json();if(!u?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(u.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user:u};}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const countBy=(rows:any[],key:string)=>rows.reduce((out:Record<string,number>,row:any)=>{const v=String(row[key]||"non_renseigne");out[v]=(out[v]||0)+1;return out;},{});
Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const paths=["candidate_service_requests?select=id,service_type,request_status,payment_status,lead_source_first,lead_source_last&order=created_at.desc&limit=5000","inscriptions?select=id,status,formation&order=created_at.desc&limit=5000","payments?select=id,amount,status,payment_type&order=created_at.desc&limit=5000","support_tickets?select=id,status&order=created_at.desc&limit=5000","prospect_attribution_events?select=source,campaign_code,created_at&order=created_at.desc&limit=5000"];const rs=await Promise.all(paths.map(p=>db(p)));if(rs.some(r=>!r.ok))throw new Error("METRICS_QUERY_FAILED");const [requests,inscriptions,payments,tickets,leads]=await Promise.all(rs.map(r=>r.json()));return reply(200,{ok:true,generated_at:new Date().toISOString(),requests:{total:requests.length,by_status:countBy(requests,"request_status"),by_service:countBy(requests,"service_type")},inscriptions:{total:inscriptions.length,by_status:countBy(inscriptions,"status"),by_formation:countBy(inscriptions,"formation")},payments:{total:payments.length,by_status:countBy(payments,"status"),confirmed_amount:payments.filter((p:any)=>p.status==="confirmed").reduce((s:number,p:any)=>s+Number(p.amount||0),0),pending_count:payments.filter((p:any)=>p.status==="pending").length},support:{total:tickets.length,by_status:countBy(tickets,"status")},leads:{total:leads.length,by_source:countBy(leads,"source"),by_campaign:countBy(leads.filter((l:any)=>l.campaign_code),"campaign_code")}},h);}catch(e){console.error("admin-dashboard-metrics",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Indicateurs indisponibles. Aucun chiffre estimé ne sera affiché."},h);}});

```

---

## candidate-portal-api (version 6; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE=(Deno.env.get("SUPABASE_URL")??"").replace(/\/$/,"");
const ORIGINS=new Set(["https://ls-psychopeda27.github.io","http://localhost:4173","http://127.0.0.1:4173"]);
function serverKey():string{const raw=Deno.env.get("SUPABASE_SECRET_KEYS");if(raw){try{const p=JSON.parse(raw);const v=p.default??Object.values(p)[0];if(typeof v==="string"&&v.length>20)return v;}catch{}}const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(legacy)return legacy;throw new Error("SERVER_KEY_UNAVAILABLE");}
const KEY=serverKey();
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function cors(origin:string){return {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, apikey, Authorization","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,headers:HeadersInit){return new Response(JSON.stringify(body),{status,headers});}
async function db(path:string,init:RequestInit={}){const h=new Headers(init.headers);h.set("apikey",KEY);h.set("Content-Type","application/json");if(!KEY.startsWith("sb_secret_"))h.set("Authorization",`Bearer ${KEY}`);return fetch(`${BASE}/rest/v1/${path}`,{...init,headers:h});}
async function userDb(path:string,token:string,pub:string,init:RequestInit={}){const h=new Headers(init.headers);h.set("apikey",pub);h.set("Authorization",`Bearer ${token}`);h.set("Content-Type","application/json");return fetch(`${BASE}/rest/v1/${path}`,{...init,headers:h});}
async function authenticate(req:Request){
 const authorization=req.headers.get("authorization")??"";
 const token=authorization.toLowerCase().startsWith("bearer ")?authorization.slice(7).trim():"";
 if(!token)return {ok:false as const,status:401,error:"Session candidat requise."};
 const who=await fetch(`${BASE}/auth/v1/user`,{headers:{apikey:KEY,Authorization:`Bearer ${token}`}});
 if(!who.ok)return {ok:false as const,status:401,error:"Session invalide ou expirée."};
 const user=await who.json();
 if(!user?.id||!UUID.test(user.id)||!user.email_confirmed_at||typeof user.email!=="string")return {ok:false as const,status:401,error:"Une adresse e-mail vérifiée est requise."};
 const email=user.email.trim().toLowerCase();
 const p=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,role,phone,access_mode&limit=1`);
 if(!p.ok)throw new Error("PROFILE_LOOKUP_FAILED");
 const profile=(await p.json())[0];
 if(!profile||profile.role!=="candidate")return {ok:false as const,status:403,error:"Compte candidat requis."};
 if(profile.email&&String(profile.email).trim().toLowerCase()!==email)return {ok:false as const,status:403,error:"L’adresse e-mail du profil ne correspond pas au compte connecté."};
 return {ok:true as const,user,profile,token};
}
async function rateLimit(id:string,windowSeconds:number,limit:number){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(`candidate-portal|${id}|${KEY}`));const hash=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,"0")).join("");const r=await db("rpc/consume_payment_rate_limit",{method:"POST",body:JSON.stringify({p_scope:"diagnostic",p_key_hash:hash,p_window_seconds:windowSeconds,p_limit:limit})});if(!r.ok)throw new Error("RATE_LIMIT_BACKEND_FAILED");const j=await r.json();const row=Array.isArray(j)?j[0]:j;return {allowed:row?.allowed===true,retry:Number(row?.retry_after_seconds||windowSeconds)};}
function clean(v:unknown,max:number){return String(v??"").trim().replace(/[\u0000-\u001f\u007f]/g,"").slice(0,max);}
async function body(req:Request){const raw=await req.text();if(raw.length>16000)throw new Error("BODY_TOO_LARGE");try{return JSON.parse(raw) as Record<string,unknown>;}catch{throw new Error("BODY_INVALID");}}
function validSupport(input:Record<string,unknown>){const cats=new Set(["compte_email","inscription","paiement","acces_cours","document","service","technique","autre"]);const category=clean(input.category,40),subject=clean(input.subject,180),description=clean(input.description,5000);if(!cats.has(category)||subject.length<4||description.length<5)return null;return {category,subject,description,priority:"normal",status:"received"};}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")??"";if(!ORIGINS.has(origin))return new Response("Origine non autorisée.",{status:403});const h=cors(origin);if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(!["GET","POST"].includes(req.method))return reply(405,{ok:false,error:"Méthode non autorisée."},h);
 try{
  if(!BASE.startsWith("https://"))throw new Error("PROJECT_URL_UNAVAILABLE");
  const action=new URL(req.url).searchParams.get("action")??"";
  if(action==="candidate-list-payment-adjustments"){
   if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);
   const a=await authenticate(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);
   const r=await db(`payment_adjustment_requests?requested_by=eq.${encodeURIComponent(a.user.id)}&select=id,adjustment_type,amount,reason,status,decision_note,resolution_reference,created_at,decided_at,payments(reference,amount,status,payment_type)&order=created_at.desc&limit=100`);
   if(!r.ok)throw new Error("CANDIDATE_ADJUSTMENT_LIST_FAILED");return reply(200,{ok:true,requests:await r.json()},h);
  }
  if(action==="candidate-request-payment-adjustment"){
   if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);
   const b=await body(req);const paymentId=String(b.payment_id??""),type=String(b.adjustment_type??""),reason=clean(b.reason,2000),amount=b.amount==null?null:Number(b.amount);const types=new Set(["refund","cancellation","dispute","duplicate_review","amount_correction"]);
   if(!UUID.test(paymentId)||!types.has(type)||reason.length<5||(amount!==null&&(!Number.isSafeInteger(amount)||amount<=0)))return reply(400,{ok:false,error:"Paiement, motif ou montant invalide."},h);
   const a=await authenticate(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);
   const p=await db(`payments?id=eq.${encodeURIComponent(paymentId)}&user_id=eq.${encodeURIComponent(a.user.id)}&select=id,amount,status&limit=1`);if(!p.ok)throw new Error("PAYMENT_LOOKUP_FAILED");const payment=(await p.json())[0];if(!payment)return reply(404,{ok:false,error:"Paiement introuvable."},h);if(amount!==null&&amount>Number(payment.amount))return reply(400,{ok:false,error:"Le montant demandé dépasse le montant du paiement."},h);
   const ins=await db("payment_adjustment_requests",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({payment_id:paymentId,requested_by:a.user.id,adjustment_type:type,amount,reason,status:"pending"})});if(!ins.ok)throw new Error("ADJUSTMENT_REQUEST_FAILED");const saved=(await ins.json())[0];const queued=await db("email_notification_outbox",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({event_type:"candidate_payment_adjustment_request",source_table:"payment_adjustment_requests",source_id:saved.id,recipient_emails:["ls-psychopeda.contact@gmail.com","agnimeladouaikpajb8@gmail.com"],subject:"[LS-PSYCHOPEDA] Demande de réexamen de paiement",body_text:[`E-mail candidat : ${a.user.email}`,`Type : ${type}`,`Montant : ${amount??"Non précisé"} F CFA`,`Motif : ${reason}`].join("\n"),status:"pending"})});if(!queued.ok)throw new Error("EMAIL_NOTIFICATION_QUEUE_FAILED");const dispatch=await fetch(`${BASE}/functions/v1/dispatch-email-notifications`,{method:"POST",headers:{apikey:KEY,Authorization:`Bearer ${KEY}`,"Content-Type":"application/json"},body:"{}"});if(!dispatch.ok)console.warn("payment adjustment notification queued for retry",dispatch.status);return reply(201,{ok:true,request:{id:saved.id,status:saved.status},message:"Votre demande de réexamen a été transmise. Aucun remboursement ni changement de droits n’est automatique."},h);
  }
  if(action==="candidate-list-homework"){
   if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const a=await authenticate(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const pub=req.headers.get("apikey")??"";if(!pub)return reply(401,{ok:false,error:"Clé client absente."},h);
   const r=await userDb("homework_assignments?select=id,title,instructions,subject,formation,assignment_type,due_at,created_at,homework_submissions(id,status,submission_text,feedback,submitted_at,returned_at)&is_published=eq.true&order=due_at.asc.nullslast,created_at.desc",a.token,pub);if(!r.ok){console.error("candidate-list-homework:",await r.text());throw new Error("HOMEWORK_LIST_FAILED");}return reply(200,{ok:true,assignments:await r.json()},h);
  }
  if(action==="candidate-submit-homework"){
   if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const b=await body(req);const assignment=String(b.assignment_id??""),submission=clean(b.submission_text,12000);if(!UUID.test(assignment)||submission.length<5)return reply(400,{ok:false,error:"Sélectionnez un devoir et saisissez une réponse suffisante."},h);const a=await authenticate(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const pub=req.headers.get("apikey")??"";if(!pub)return reply(401,{ok:false,error:"Clé client absente."},h);
   const r=await userDb("homework_submissions",a.token,pub,{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({assignment_id:assignment,user_id:a.user.id,submission_text:submission,status:"submitted"})});if(!r.ok){const detail=await r.text();console.error("candidate-submit-homework:",detail);if(detail.includes("homework_submissions_assignment_id_user_id_key"))return reply(409,{ok:false,error:"Vous avez déjà remis ce devoir. Contactez l’équipe pour un complément."},h);return reply(409,{ok:false,error:"Remise refusée : vérifiez vos droits d’accès et la date limite."},h);}const submissionRow=(await r.json())[0]??null;const queued=await db("email_notification_outbox",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({event_type:"candidate_homework_submission",source_table:"homework_submissions",source_id:submissionRow?.id??null,recipient_emails:["ls-psychopeda.contact@gmail.com","agnimeladouaikpajb8@gmail.com"],subject:"[LS-PSYCHOPEDA] Nouveau devoir remis",body_text:[`E-mail candidat : ${a.user.email}`,`Devoir : ${assignment}`,`Réponse : ${submission}`].join("\n"),status:"pending"})});if(!queued.ok)throw new Error("EMAIL_NOTIFICATION_QUEUE_FAILED");const dispatch=await fetch(`${BASE}/functions/v1/dispatch-email-notifications`,{method:"POST",headers:{apikey:KEY,Authorization:`Bearer ${KEY}`,"Content-Type":"application/json"},body:"{}"});if(!dispatch.ok)console.warn("homework submission notification queued for retry",dispatch.status);return reply(201,{ok:true,submission:submissionRow},h);
  }
  if(action==="candidate-list-videos"){
   if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const a=await authenticate(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const pub=req.headers.get("apikey")??"";if(!pub)return reply(401,{ok:false,error:"Clé client absente."},h);
   const r=await userDb("video_library?select=id,title,description,subject,formation,content_type,provider,playback_url,thumbnail_path,access_level,position&is_published=eq.true&order=position.asc",a.token,pub);if(!r.ok){console.error("candidate-list-videos:",await r.text());throw new Error("VIDEO_CATALOG_READ_FAILED");}return reply(200,{ok:true,videos:await r.json()},h);
  }
  if(action==="candidate-list-support-tickets"){
   if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const a=await authenticate(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db(`support_tickets?user_id=eq.${encodeURIComponent(a.user.id)}&select=id,reference,category,subject,description,status,created_at,updated_at,resolved_at,support_ticket_messages(id,sender_role,message,created_at)&order=created_at.desc&limit=50`);if(!r.ok)throw new Error("SUPPORT_TICKET_LIST_FAILED");return reply(200,{ok:true,tickets:await r.json()},h);
  }
  if(action==="candidate-reply-support-ticket"){
   if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const b=await body(req);const ticketId=clean(b.ticket_id,50),message=clean(b.message,5000);if(!UUID.test(ticketId)||message.length<1)return reply(400,{ok:false,error:"Référence de ticket ou message invalide."},h);const a=await authenticate(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const limit=await rateLimit(`support-reply:${a.user.id}`,86400,20);if(!limit.allowed)return reply(429,{ok:false,error:"Limite quotidienne de réponses atteinte."},{...h,"Retry-After":String(limit.retry)});const found=await db(`support_tickets?id=eq.${encodeURIComponent(ticketId)}&user_id=eq.${encodeURIComponent(a.user.id)}&status=in.(received,in_progress,waiting_candidate)&select=id&limit=1`);if(!found.ok)throw new Error("SUPPORT_TICKET_LOOKUP_FAILED");if(!(await found.json()).length)return reply(404,{ok:false,error:"Ticket introuvable ou fermé."},h);const ins=await db("support_ticket_messages",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({ticket_id:ticketId,message,sender_id:a.user.id,sender_email:a.user.email,sender_role:"candidate"})});if(!ins.ok)throw new Error("SUPPORT_REPLY_INSERT_FAILED");const savedMessage=(await ins.json())[0];const queued=await db("email_notification_outbox",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({event_type:"candidate_support_message",source_table:"support_ticket_messages",source_id:savedMessage?.id??null,recipient_emails:["ls-psychopeda.contact@gmail.com","agnimeladouaikpajb8@gmail.com"],subject:`[LS-PSYCHOPEDA] Réponse candidat — ticket ${ticketId}`,body_text:[`E-mail candidat : ${a.user.email}`,`Ticket : ${ticketId}`,`Message : ${message}`].join("\n"),status:"pending"})});if(!queued.ok)throw new Error("EMAIL_NOTIFICATION_QUEUE_FAILED");const dispatch=await fetch(`${BASE}/functions/v1/dispatch-email-notifications`,{method:"POST",headers:{apikey:KEY,Authorization:`Bearer ${KEY}`,"Content-Type":"application/json"},body:"{}"});if(!dispatch.ok)console.warn("support reply notification queued for retry",dispatch.status);return reply(201,{ok:true,message:"Votre réponse a été ajoutée au ticket."},h);
  }
  if(action==="submit-support-ticket"){
   if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const b=await body(req);const valid=validSupport(b);if(!valid)return reply(400,{ok:false,error:"Catégorie, objet ou description invalide."},h);const a=await authenticate(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const limit=await rateLimit(`support-new:${a.user.id}`,86400,5);if(!limit.allowed)return reply(429,{ok:false,error:"Limite quotidienne de demandes atteinte. Répondez à un ticket existant ou contactez la Direction."},{...h,"Retry-After":String(limit.retry)});const bytes=new Uint8Array(5);crypto.getRandomValues(bytes);const suffix=Array.from(bytes,v=>v.toString(16).padStart(2,"0")).join("").slice(0,8).toUpperCase();const ref=`LST-${Date.now().toString(36).toUpperCase()}-${suffix}`;const ins=await db("support_tickets",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({...valid,user_id:a.user.id,email:a.user.email,reference:ref})});if(!ins.ok)throw new Error("SUPPORT_TICKET_INSERT_FAILED");const ticket=(await ins.json())[0];if(!ticket?.id)throw new Error("SUPPORT_TICKET_ID_MISSING");const queued=await db("email_notification_outbox",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({event_type:"candidate_support_ticket",source_table:"support_tickets",source_id:ticket.id,recipient_emails:["ls-psychopeda.contact@gmail.com","agnimeladouaikpajb8@gmail.com"],subject:`[LS-PSYCHOPEDA] Nouvelle demande d’assistance — ${ticket.reference}`,body_text:[`Référence : ${ticket.reference}`,`E-mail candidat : ${a.user.email}`,`Catégorie : ${valid.category}`,`Objet : ${valid.subject}`,`Description : ${valid.description}`].join("\n"),status:"pending"})});if(!queued.ok)throw new Error("EMAIL_NOTIFICATION_QUEUE_FAILED");const dispatch=await fetch(`${BASE}/functions/v1/dispatch-email-notifications`,{method:"POST",headers:{apikey:KEY,Authorization:`Bearer ${KEY}`,"Content-Type":"application/json"},body:"{}"});if(!dispatch.ok)console.warn("support ticket notification queued for retry",dispatch.status);return reply(201,{ok:true,ticket:{id:ticket.id,reference:ticket.reference,status:ticket.status},message:"Votre demande a été enregistrée."},h);
  }
  return reply(404,{ok:false,error:"Action inconnue."},h);
 }catch(error){const code=error instanceof Error?error.message:"UNKNOWN";console.error("candidate-portal-api:",code);if(code==="BODY_TOO_LARGE")return reply(413,{ok:false,error:"Demande trop volumineuse."},h);if(code==="BODY_INVALID")return reply(400,{ok:false,error:"Données invalides."},h);return reply(503,{ok:false,error:"Service candidat temporairement indisponible."},h);}
});

```