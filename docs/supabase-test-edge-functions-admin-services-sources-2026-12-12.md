# Sources Edge Functions — services administratifs, sécurité métier et support

Projet TEST `efwkgksgpcwjcjbzwtia`. Export en lecture seule du 12 décembre 2026. Ne pas déployer directement depuis ce document.

## admin-list-premium-options (version 1; verify_jwt=false)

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

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const [pr,dr]=await Promise.all([db("payments?status=eq.confirmed&service_code=in.(coffre_fort,guides_premium)&select=id,user_id,amount,reference,service_code,service_label,confirmed_at&order=confirmed_at.desc&limit=100"),db("documents?is_premium=eq.true&select=id,title,description,is_premium,access_level&order=created_at.desc&limit=100")]);if(!pr.ok||!dr.ok)throw new Error("PREMIUM_LOOKUP_FAILED");const payments=await pr.json(),documents=await dr.json(),ids=[...new Set(payments.map((p:any)=>p.user_id).filter(Boolean))];let profiles:any[]=[],access:any[]=[];if(ids.length){const list=ids.map((id:string)=>`"${id}"`).join(",");const [p,r]=await Promise.all([db(`profiles?id=in.(${encodeURIComponent(list)})&select=id,display_name,phone`),db(`premium_access?user_id=in.(${encodeURIComponent(list)})&select=user_id,document_id,active,expires_at`)]);if(!p.ok||!r.ok)throw new Error("PREMIUM_ENRICHMENT_FAILED");profiles=await p.json();access=await r.json();}const map=new Map(profiles.map(p=>[p.id,p]));return reply(200,{ok:true,payments:payments.map((p:any)=>({...p,candidate_name:map.get(p.user_id)?.display_name||"Candidat",candidate_phone:map.get(p.user_id)?.phone||"",granted_document_ids:access.filter(x=>x.user_id===p.user_id&&x.active).map(x=>x.document_id)})),documents},h);}catch(e){console.error("admin-list-premium-options",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Droits Premium indisponibles."},h);}});

```

---

## admin-grant-premium-access (version 1; verify_jwt=false)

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

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);let b:Record<string,unknown>;try{b=await req.json();}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const payment=String(b.payment_id??""),doc=String(b.document_id??"");if(!UUID.test(payment)||!UUID.test(doc))return reply(400,{ok:false,error:"Paiement ou document invalide."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("rpc/admin_grant_premium_access",{method:"POST",body:JSON.stringify({p_payment_id:payment,p_document_id:doc,p_admin_id:a.user.id,p_expires_at:null})});if(!r.ok){const detail=await r.text();if(detail.includes("payment_not_confirmed"))return reply(409,{ok:false,error:"Le paiement doit être confirmé avant l’ouverture du Coffre-fort."},h);if(detail.includes("payment_not_premium"))return reply(400,{ok:false,error:"Ce paiement ne concerne pas un service Premium."},h);throw new Error("PREMIUM_GRANT_FAILED");}return reply(200,{ok:true,payment_id:payment,document_id:doc,message:"Accès Premium accordé et inscrit dans le journal administratif."},h);}catch(e){console.error("admin-grant-premium-access",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Attribution Premium indisponible."},h);}});

```

---

## admin-list-urgent-engine (version 1; verify_jwt=false)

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

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const [c,r]=await Promise.all([db("urgent_engine_campaigns?select=*&order=created_at.desc&limit=100"),db("urgent_engine_reservations?select=*,candidate_service_requests(reference,full_name,phone,expected_amount,request_status,payment_status)&order=created_at.desc&limit=300")]);if(!c.ok||!r.ok)throw new Error("URGENT_ENGINE_LIST_FAILED");return reply(200,{ok:true,campaigns:await c.json(),reservations:await r.json()},h);}catch(e){console.error("admin-list-urgent-engine",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Suivi du Moteur d’urgence indisponible."},h);}});

```

---

## admin-upsert-urgent-engine-campaign (version 1; verify_jwt=false)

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

const clean=(v:unknown,n:number)=>String(v??"").trim().slice(0,n);
Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);let b:Record<string,unknown>;try{b=await req.json();}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const code=clean(b.campaign_code,80),title=clean(b.title,180),capacity=Number(b.capacity),start=Date.parse(String(b.starts_at??"")),end=Date.parse(String(b.ends_at??"")),id=b.campaign_id==null?null:String(b.campaign_id);if((id&&!UUID.test(id))||code.length<3||title.length<3||!Number.isInteger(capacity)||capacity<1||capacity>15||!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return reply(400,{ok:false,error:"Code, titre, capacité (1 à 15) et période valide obligatoires."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("rpc/admin_upsert_urgent_engine_campaign",{method:"POST",body:JSON.stringify({p_campaign_id:id,p_campaign_code:code,p_title:title,p_capacity:capacity,p_is_active:b.is_active===true,p_starts_at:new Date(start).toISOString(),p_ends_at:new Date(end).toISOString(),p_admin_id:a.user.id})});if(!r.ok)throw new Error("CAMPAIGN_SAVE_FAILED");return reply(200,{ok:true,campaign_id:await r.json()},h);}catch(e){console.error("admin-upsert-urgent-engine-campaign",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Campagne non enregistrée."},h);}});

```

---

## admin-review-urgent-engine-reservation (version 1; verify_jwt=false)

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

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);let b:Record<string,unknown>;try{b=await req.json();}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const id=String(b.reservation_id??""),decision=String(b.decision??"");if(!UUID.test(id)||!["approved","rejected"].includes(decision))return reply(400,{ok:false,error:"Réservation ou décision invalide."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("rpc/admin_review_urgent_engine_reservation",{method:"POST",body:JSON.stringify({p_reservation_id:id,p_decision:decision,p_admin_id:a.user.id})});if(!r.ok){const msg=await r.text();return reply(409,{ok:false,error:msg.includes("urgent_campaign_full")?"Toutes les places de cette campagne sont attribuées.":msg.includes("urgent_campaign_not_open")?"La campagne n’est pas ouverte à la réservation.":"Décision non appliquée."},h);}return reply(200,{ok:true,result:await r.json()},h);}catch(e){console.error("admin-review-urgent-engine-reservation",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Réservation non traitée."},h);}});

```

---

## admin-list-payment-adjustments (version 1; verify_jwt=false)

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

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("payment_adjustment_requests?select=*,payments(id,amount,status,reference,payment_type)&order=created_at.desc&limit=300");if(!r.ok)throw new Error("ADJUSTMENT_LIST_FAILED");return reply(200,{ok:true,requests:await r.json()},h);}catch(e){console.error("admin-list-payment-adjustments",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Demandes de réexamen indisponibles."},h);}});

```

---

## admin-update-payment-adjustment (version 1; verify_jwt=false)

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

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>5000)return reply(413,{ok:false,error:"Requête trop volumineuse."},h);let b:Record<string,unknown>;try{b=JSON.parse(raw||"{}");}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const id=String(b.request_id??""),status=String(b.status??""),note=String(b.note??"").trim().slice(0,2000),ref=String(b.resolution_reference??"").trim().slice(0,160);if(!UUID.test(id)||!["approved","rejected","processed"].includes(status)||(status==="processed"&&(note.length<5||ref.length<3)))return reply(400,{ok:false,error:"Décision, motif ou référence de traitement invalide."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const current=await db(`payment_adjustment_requests?id=eq.${encodeURIComponent(id)}&select=status&limit=1`);if(!current.ok)throw new Error("ADJUSTMENT_LOOKUP_FAILED");const previous=(await current.json())[0]?.status;if(!previous)return reply(404,{ok:false,error:"Demande introuvable."},h);if((status==="processed"&&previous!=="approved")||(status!=="processed"&&previous!=="pending"))return reply(409,{ok:false,error:"Transition de statut non autorisée."},h);const r=await db(`payment_adjustment_requests?id=eq.${encodeURIComponent(id)}&status=eq.${encodeURIComponent(previous)}`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({status,decision_note:note||null,resolution_reference:ref||null,resolution_note:status==="processed"?note:null,decided_by:a.user.id,decided_at:new Date().toISOString(),updated_at:new Date().toISOString()})});if(!r.ok)throw new Error("ADJUSTMENT_UPDATE_FAILED");const rows=await r.json();if(!rows.length)return reply(409,{ok:false,error:"Demande déjà mise à jour."},h);const audit=await db("admin_audit_log",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({table_name:"payment_adjustment_requests",record_id:id,action:`${status}_adjustment`,actor_user_id:a.user.id,new_data:{status,note,resolution_reference:ref||null}})});if(!audit.ok)console.error("payment adjustment audit log failed");return reply(200,{ok:true,message:status==="processed"?"Traitement manuel consigné. Aucun paiement automatique n’a été déclenché.":"Décision enregistrée."},h);}catch(e){console.error("admin-update-payment-adjustment",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Décision non enregistrée."},h);}});

```

---

## admin-list-support-tickets (version 3; verify_jwt=false)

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

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("support_tickets?select=*,support_ticket_messages(id,sender_role,message,created_at)&order=created_at.desc&limit=1000");if(!r.ok)throw new Error("ADMIN_SUPPORT_LIST_FAILED");return reply(200,{ok:true,tickets:await r.json()},h);}catch(e){console.error("admin-list-support-tickets",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"File d’assistance indisponible."},h);}});

```

---

## admin-update-support-ticket (version 1; verify_jwt=false)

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

const STATUSES=new Set(["received","in_progress","waiting_candidate","resolved","closed"]);
Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>12000)return reply(413,{ok:false,error:"Requête trop volumineuse."},h);let b:Record<string,unknown>;try{b=JSON.parse(raw||"{}");}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const id=String(b.ticket_id??""),status=String(b.status??""),message=String(b.message??"").trim().replace(/[\u0000-\u001f\u007f]/g,"").slice(0,5000);if(!UUID.test(id))return reply(400,{ok:false,error:"Référence de ticket invalide."},h);if(!STATUSES.has(status))return reply(400,{ok:false,error:"Statut de ticket invalide."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const patch:Record<string,unknown>={status,updated_at:new Date().toISOString()};if(status==="resolved"||status==="closed")patch.resolved_at=new Date().toISOString();const updated=await db(`support_tickets?id=eq.${encodeURIComponent(id)}`,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(patch)});if(!updated.ok)throw new Error("SUPPORT_TICKET_UPDATE_FAILED");const rows=await updated.json();if(!rows.length)return reply(404,{ok:false,error:"Ticket introuvable."},h);if(message){const inserted=await db("support_ticket_messages",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({ticket_id:id,sender_id:a.user.id,sender_role:"admin",message})});if(!inserted.ok)throw new Error("SUPPORT_ADMIN_REPLY_FAILED");}const audit=await db("admin_audit_log",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({table_name:"support_tickets",record_id:id,action:`status_${status}`,actor_user_id:a.user.id,new_data:{status}})});if(!audit.ok)console.error("support ticket audit log failed");return reply(200,{ok:true,message:"Ticket mis à jour."},h);}catch(e){console.error("admin-update-support-ticket",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Mise à jour du ticket impossible."},h);}});

```

---

## admin-list-daily-exercises (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC||!BASE.startsWith("https://"))throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("daily_exercises?select=id,exercise_date,subject,title,question,options,answer_index,explanation,position,is_published,created_at&order=exercise_date.desc,subject.asc,position.asc&limit=200");if(!r.ok)throw new Error("DAILY_EXERCISE_ADMIN_LIST_FAILED");return reply(200,{ok:true,exercises:await r.json()},h);}catch(e){console.error("admin-list-daily-exercises",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Gestion des exercices indisponible."},h);}});

```

---

## admin-upsert-daily-exercise (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC||!BASE.startsWith("https://"))throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}

const subjects=new Set(["logique","sgfp","psychopedagogie"]);
Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>12000)return reply(413,{ok:false,error:"Requête trop volumineuse."},h);let b:Record<string,unknown>;try{b=JSON.parse(raw||"{}");}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const options=Array.isArray(b.options)?b.options.map(x=>String(x).trim()):[],answer=Number(b.answer_index),title=String(b.title??"").trim(),question=String(b.question??"").trim(),explanation=String(b.explanation??"").trim(),subject=String(b.subject??""),id=String(b.id??"").trim();if(!subjects.has(subject)||options.length!==4||!Number.isInteger(answer)||answer<0||answer>3||title.length<3||question.length<5||explanation.length<3||!id||id.length>120)return reply(400,{ok:false,error:"Vérifiez la matière, les quatre choix, la réponse et l’explication."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("rpc/admin_upsert_daily_exercise",{method:"POST",body:JSON.stringify({p_exercise_id:id,p_exercise_date:b.exercise_date||new Date().toISOString().slice(0,10),p_subject:subject,p_title:title,p_question:question,p_options:options,p_answer_index:answer,p_explanation:explanation,p_position:Number.isInteger(b.position)?b.position:0,p_is_published:b.is_published===true,p_admin_id:a.user.id})});if(!r.ok)throw new Error("DAILY_EXERCISE_UPSERT_FAILED");return reply(200,{ok:true,exercise_id:await r.json()},h);}catch(e){console.error("admin-upsert-daily-exercise",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Enregistrement de l’exercice indisponible."},h);}});

```