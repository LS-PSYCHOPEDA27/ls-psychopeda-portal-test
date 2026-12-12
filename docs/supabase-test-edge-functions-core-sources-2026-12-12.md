# Sources récupérées — Edge Functions Supabase TEST

Projet : `efwkgksgpcwjcjbzwtia`. Export en lecture seule du 12 décembre 2026. Ne pas déployer directement depuis ce document.

## submit-diagnostic (version 5; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PUBLIC_KEY = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const RATE_LIMIT_PEPPER = Deno.env.get("RATE_LIMIT_PEPPER") ?? "";
const ALLOWED_ORIGINS = new Set([
  "https://ls-psychopeda27.github.io",
]);

const json = (status: number, body: Record<string, unknown>, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...Object.fromEntries(new Headers(headers)) },
  });

function cors(origin: string) {
  if (!ALLOWED_ORIGINS.has(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
const clean = (value: unknown, max: number) =>
  String(value ?? "").trim().replace(/[\u0000-\u001f\u007f]/g, "").slice(0, max);
function normalizeCiPhone(input: unknown) {
  const digits = String(input ?? "").replace(/\D/g, "");
  const local = digits.startsWith("225") ? digits.slice(3) : digits;
  if (!/^(01|05|07)\d{8}$/.test(local)) throw new Error("PHONE_INVALID");
  return `+225${local}`;
}
async function adminFetch(path: string, init: RequestInit = {}) {
  if (!PROJECT_URL.startsWith("https://") || !SERVICE_KEY) throw new Error("SERVER_CONFIG_MISSING");
  const headers = new Headers(init.headers);
  headers.set("apikey", SERVICE_KEY);
  headers.set("Content-Type", "application/json");
  if (!SERVICE_KEY.startsWith("sb_secret_")) headers.set("Authorization", `Bearer ${SERVICE_KEY}`);
  return fetch(`${PROJECT_URL.replace(/\/$/, "")}/rest/v1/${path}`, { ...init, headers });
}
async function rateLimit(userId: string) {
  if (RATE_LIMIT_PEPPER.length < 32) throw new Error("RATE_LIMIT_CONFIG_MISSING");
  const bytes = new TextEncoder().encode(`diagnostic|diagnostic:${userId}|${RATE_LIMIT_PEPPER}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join("");
  const response = await adminFetch("rpc/consume_payment_rate_limit", {
    method: "POST",
    body: JSON.stringify({ p_scope: "diagnostic", p_key_hash: hash, p_window_seconds: 86400, p_limit: 3 }),
  });
  if (!response.ok) throw new Error("RATE_LIMIT_BACKEND_FAILED");
  const value = await response.json();
  const row = Array.isArray(value) ? value[0] : value;
  return { allowed: Boolean(row?.allowed), retryAfter: Number(row?.retry_after_seconds ?? 86400) };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  const headers = cors(origin);
  if (!headers) return new Response("Origine non autorisée.", { status: 403 });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json(405, { ok: false, error: "Méthode non autorisée." }, headers);
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > 8000) return json(413, { ok: false, error: "Formulaire trop volumineux." }, headers);

  const bearer = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!bearer) return json(401, { ok: false, error: "Connectez-vous à votre compte candidat." }, headers);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw || "{}"); } catch { return json(400, { ok: false, error: "Données invalides." }, headers); }
  if (clean(body.website, 200)) return json(202, { ok: true, message: "Demande reçue." }, headers);

  const fullName = clean(body.full_name, 120);
  const diploma = clean(body.diploma, 120);
  const targetExam = clean(body.target_exam, 160);
  const priority = clean(body.priority, 160);
  const details = clean(body.details, 1500);
  if (fullName.length < 2 || diploma.length < 2 || targetExam.length < 2 || priority.length < 2) {
    return json(400, { ok: false, error: "Veuillez renseigner le nom, le diplôme, le concours et le besoin prioritaire." }, headers);
  }
  if (!PROJECT_URL.startsWith("https://") || !PUBLIC_KEY) return json(503, { ok: false, error: "Service temporairement indisponible." }, headers);

  try {
    const who = await fetch(`${PROJECT_URL.replace(/\/$/, "")}/auth/v1/user`, {
      headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${bearer}` },
    });
    if (!who.ok) return json(401, { ok: false, error: "Session invalide ou expirée." }, headers);
    const user = await who.json();
    if (!user?.id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(user.id)) {
      return json(401, { ok: false, error: "Utilisateur non authentifié." }, headers);
    }
    if (!user.email_confirmed_at || typeof user.email !== "string") return json(403, { ok: false, error: "Vérifiez votre adresse e-mail avant de demander une Auscultation." }, headers);

    const profileResponse = await adminFetch(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,phone,role&limit=1`);
    if (!profileResponse.ok) throw new Error("PROFILE_LOOKUP_FAILED");
    const profile = (await profileResponse.json())[0];
    if (!profile || profile.role !== "candidate") return json(403, { ok: false, error: "Compte candidat requis." }, headers);
    const email = String(user.email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(403, { ok: false, error: "Adresse e-mail de compte invalide." }, headers);
    if (profile.email && String(profile.email).trim().toLowerCase() !== email) return json(403, { ok: false, error: "L’adresse e-mail du profil ne correspond pas au compte connecté." }, headers);
    const rawContactPhone = clean(body.phone || profile.phone, 30);
    let contactPhone: string | null = null;
    if (rawContactPhone) {
      try { contactPhone = normalizeCiPhone(rawContactPhone); }
      catch { return json(400, { ok: false, error: "Téléphone de contact invalide." }, headers); }
    }

    const limit = await rateLimit(user.id);
    if (!limit.allowed) return json(429, { ok: false, error: "Une demande récente existe déjà pour ce compte. Contactez la Direction si nécessaire." }, { ...headers, "Retry-After": String(limit.retryAfter) });

    const random = new Uint8Array(5);
    crypto.getRandomValues(random);
    const reference = `LSA-${Array.from(random, (v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
    const source = clean(body.lead_source, 30).toUpperCase();
    const allowedSources = new Set(["FACEBOOK", "YOUTUBE", "WHATSAPP", "SMS", "EMAIL", "SITE_WEB", "PARRAINAGE", "AUTRE"]);
    const leadSource = allowedSources.has(source) ? source : "SITE_WEB";
    const row = {
      user_id: user.id, email, reference, full_name: fullName, diploma, phone: contactPhone,
      target_exam: targetExam, priority, details, service_amount: 1000,
      payment_status: "pending", request_status: "received",
      lead_source_first: leadSource, lead_source_last: leadSource,
      utm_source: clean(body.utm_source, 120) || null,
      utm_medium: clean(body.utm_medium, 120) || null,
      utm_campaign: clean(body.utm_campaign, 160) || null,
      campaign_code: clean(body.campaign_code, 120) || null,
    };
    const inserted = await adminFetch("diagnostic_requests", {
      method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row),
    });
    if (!inserted.ok) { console.error("submit-diagnostic insert failed", await inserted.text()); throw new Error("DIAGNOSTIC_INSERT_FAILED"); }
    const records = await inserted.json();
    if (!records[0]?.id) throw new Error("DIAGNOSTIC_ID_MISSING");
    const notificationBody = [
      "Nouvelle demande d’Auscultation LS-PSYCHOPEDA",
      `Référence : ${reference}`,
      `Nom : ${fullName}`,
      `E-mail : ${email}`,
      ...(contactPhone ? [`Téléphone de contact : ${contactPhone}`] : []),
      `Concours visé : ${targetExam}`,
      `Diplôme : ${diploma}`,
      `Priorité : ${priority}`,
      `Précisions : ${details || "Aucune"}`,
      "Montant : 1 000 F CFA"
    ].join("\n");
    const queued = await adminFetch("email_notification_outbox", {
      method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        event_type: "candidate_diagnostic_request",
        source_table: "diagnostic_requests",
        source_id: records[0].id,
        recipient_emails: ["ls-psychopeda.contact@gmail.com", "agnimeladouaikpajb8@gmail.com"],
        subject: `[LS-PSYCHOPEDA] Nouvelle Auscultation — ${reference}`,
        body_text: notificationBody,
        status: "pending"
      })
    });
    if (!queued.ok) throw new Error("EMAIL_NOTIFICATION_QUEUE_FAILED");
    const dispatchBase = PROJECT_URL.endsWith("/") ? PROJECT_URL.slice(0, -1) : PROJECT_URL;
    const dispatch = await fetch(`${dispatchBase}/functions/v1/dispatch-email-notifications`, { method: "POST", headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" }, body: "{}" });
    if (!dispatch.ok) console.warn("diagnostic notification queued for retry", dispatch.status);

    try {
      const attribution = await adminFetch("prospect_attribution_events", {
        method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ phone: contactPhone, email, source: leadSource, captured_from: "diagnostic", consent_contact: true, utm_source: row.utm_source, utm_medium: row.utm_medium, utm_campaign: row.utm_campaign, campaign_code: row.campaign_code }),
      });
      if (!attribution.ok) console.error("diagnostic attribution event not recorded");
    } catch (error) { console.error("diagnostic attribution event unavailable", error); }

    return json(201, { ok: true, diagnostic_request_id: records[0].id, reference, amount: 1000, payment_status: "pending", message: "Demande enregistrée. Vous pouvez maintenant déclarer le paiement de 1 000 F CFA dans votre espace candidat." }, headers);
  } catch (error) {
    console.error("submit-diagnostic", error instanceof Error ? error.message : "UNKNOWN");
    return json(503, { ok: false, error: "Service d’Auscultation indisponible. Aucun paiement ni accès n’a été enregistré." }, headers);
  }
});

```

---

## daily-exercise-quota (version 4; verify_jwt=false)

### index.ts

```ts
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
  if(!profile||!['candidate','admin'].includes(profile.role)||(profile.role==="candidate"&&profile.access_mode!=="active"))return {ok:false as const,status:403,error:"Accès réservé aux comptes candidats actifs."};
  return {ok:true as const,user,email,visitorKeyHash:hash};
}

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);try{const v=await visitor(req);if(!v.ok)return reply(v.status,{ok:false,error:v.error},h);const r=await db("rpc/get_daily_exercise_quota",{method:"POST",body:JSON.stringify({p_visitor_key_hash:v.visitorKeyHash})});if(!r.ok)throw new Error("QUOTA_LOOKUP_FAILED");return reply(200,{ok:true,...await r.json()},h);}catch(e){console.error("daily-exercise-quota",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Compteur des essais indisponible. Vérifiez la migration."},h);}});

```

---

## daily-exercise-submit (version 4; verify_jwt=false)

### index.ts

```ts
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
  if(!profile||!['candidate','admin'].includes(profile.role)||(profile.role==="candidate"&&profile.access_mode!=="active"))return {ok:false as const,status:403,error:"Accès réservé aux comptes candidats actifs."};
  return {ok:true as const,user,email,visitorKeyHash:hash};
}

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);let b:Record<string,unknown>;try{b=await req.json();}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const id=String(b.exercise_id??""),selected=Number(b.selected_index),request=String(b.request_id??"");if(id.length<1||id.length>120||!Number.isInteger(selected)||selected<0||selected>3||!UUID.test(request))return reply(400,{ok:false,error:"Réponse ou identifiant invalide."},h);try{const v=await visitor(req);if(!v.ok)return reply(v.status,{ok:false,error:v.error},h);const today=new Date().toISOString().slice(0,10);const ex=await db(`daily_exercises?id=eq.${encodeURIComponent(id)}&exercise_date=eq.${today}&is_published=eq.true&select=id,answer_index&limit=1`);if(!ex.ok)throw new Error("EXERCISE_LOOKUP_FAILED");const item=(await ex.json())[0];if(!item)return reply(404,{ok:false,error:"Cet exercice n’est plus disponible."},h);const delay=Number(Deno.env.get("DAILY_EXERCISE_CORRECTION_DELAY_MINUTES"));if(!Number.isInteger(delay)||delay<5||delay>10080)throw new Error("DAILY_EXERCISE_CORRECTION_DELAY_NOT_CONFIGURED");const available=new Date(Date.now()+delay*60000).toISOString();const r=await db("rpc/submit_daily_exercise_answer",{method:"POST",body:JSON.stringify({p_visitor_key_hash:v.visitorKeyHash,p_exercise_id:id,p_request_id:request,p_selected_index:selected,p_answer_index:item.answer_index,p_is_correct:selected===item.answer_index,p_correction_available_at:available})});if(!r.ok)throw new Error("EXERCISE_SUBMISSION_FAILED");const out=await r.json();if(out.status==="quota_exhausted")return reply(429,{ok:false,...out,message:"Vos deux essais gratuits sont épuisés. Contactez la Direction pour connaître les modalités d’accès."},h);return reply(200,{ok:true,status:out.status,attempts_used:out.attempts_used,attempts_remaining:out.attempts_remaining,correction_available_at:out.correction_available_at,message:out.status==="duplicate"?"Cette réponse a déjà été enregistrée.":"Réponse enregistrée. La correction sera accessible après le délai prévu."},h);}catch(e){console.error("daily-exercise-submit",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Enregistrement de la réponse indisponible. Aucun essai ne doit être considéré comme consommé."},h);}});

```

---

## daily-exercise-correction (version 4; verify_jwt=false)

### index.ts

```ts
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
  if(!profile||!['candidate','admin'].includes(profile.role)||(profile.role==="candidate"&&profile.access_mode!=="active"))return {ok:false as const,status:403,error:"Accès réservé aux comptes candidats actifs."};
  return {ok:true as const,user,email,visitorKeyHash:hash};
}

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const id=new URL(req.url).searchParams.get("exercise_id")??"";if(!id||id.length>120)return reply(400,{ok:false,error:"Exercice invalide."},h);try{const v=await visitor(req);if(!v.ok)return reply(v.status,{ok:false,error:v.error},h);const r=await db("rpc/get_daily_exercise_correction",{method:"POST",body:JSON.stringify({p_visitor_key_hash:v.visitorKeyHash,p_exercise_id:id})});if(!r.ok)throw new Error("CORRECTION_LOOKUP_FAILED");const state=await r.json();if(state.status==="no_submission")return reply(404,{ok:false,error:"Aucune réponse enregistrée pour cet exercice."},h);if(state.status==="locked")return reply(423,{ok:false,status:"locked",correction_available_at:state.correction_available_at,message:"La correction est encore différée."},h);const ex=await db(`daily_exercises?id=eq.${encodeURIComponent(id)}&select=options,explanation&limit=1`);if(!ex.ok)throw new Error("CORRECTION_CONTENT_LOOKUP_FAILED");const content=(await ex.json())[0];if(!content)return reply(404,{ok:false,error:"Correction indisponible."},h);return reply(200,{ok:true,status:"available",selected_index:state.selected_index,answer_index:state.answer_index,is_correct:state.is_correct,correct_answer:content.options[state.answer_index],explanation:content.explanation,submitted_at:state.submitted_at},h);}catch(e){console.error("daily-exercise-correction",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Correction indisponible."},h);}});

```

---

## submit-service-request (version 9; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") ?? "";
const ORIGINS = new Set([
  "https://ls-psychopeda27.github.io",
  "http://localhost:4173",
  "http://127.0.0.1:4173"
]);
const SERVICES: Record<string, { label: string; amount: number }> = {
  registration: { label: "Demande d’inscription", amount: 2000 },
  diagnostic: { label: "Auscultation", amount: 1000 },
  plan_cadenas: { label: "PLAN-CADENAS", amount: 1000 },
  premium_guide: { label: "Guide Premium", amount: 5000 },
  moteur_urgence: { label: "Moteur d’urgence (15 places offertes sous réserve de disponibilité)", amount: 1000 },
  coffre_fort: { label: "Coffre-fort Premium", amount: 1000 }
};
const LEAD_SOURCES = new Set(["FACEBOOK","YOUTUBE","WHATSAPP","SMS","EMAIL","SITE_WEB","PARRAINAGE","AUTRE","NON_IDENTIFIE"]);

function serverKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      const value = parsed.default ?? Object.values(parsed)[0];
      if (typeof value === "string" && value.length > 20) return value;
    } catch { /* use legacy key fallback */ }
  }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  throw new Error("SERVER_KEY_UNAVAILABLE");
}
const key = serverKey();
function headersFor(origin: string) {
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, apikey, Authorization",
    "Vary": "Origin"
  };
}
function response(status: number, body: Record<string, unknown>, headers: HeadersInit) {
  return new Response(JSON.stringify(body), { status, headers });
}
function clean(value: unknown, max = 160): string {
  return String(value ?? "").trim().replace(/[\u0000-\u001f\u007f]/g, "").slice(0, max);
}
async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
function reference(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  const suffix = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `LSR-${Date.now().toString(36).toUpperCase()}-${suffix}`;
}
async function db(path: string, init: RequestInit = {}): Promise<Response> {
  const h = new Headers(init.headers);
  h.set("apikey", key);
  h.set("Content-Type", "application/json");
  if (!key.startsWith("sb_secret_")) h.set("Authorization", `Bearer ${key}`);
  return fetch(`${PROJECT_URL.replace(/\/$/, "")}/rest/v1/${path}`, { ...init, headers: h });
}
async function rateLimit(scope: string, identifier: string): Promise<{ allowed: boolean; retryAfter: number }> {
  const hash = await sha256(`${scope}|${identifier.slice(0, 256)}|${key}`);
  const r = await db("rpc/consume_payment_rate_limit", {
    method: "POST",
    body: JSON.stringify({ p_scope: scope, p_key_hash: hash, p_window_seconds: 3600, p_limit: 5 })
  });
  if (!r.ok) throw new Error("RATE_LIMIT_BACKEND_FAILED");
  const data = await r.json();
  const row = Array.isArray(data) ? data[0] : data;
  return { allowed: row?.allowed === true, retryAfter: Number(row?.retry_after_seconds || 3600) };
}
function validate(input: Record<string, unknown>) {
  const serviceType = clean(input.service_type, 40);
  const service = SERVICES[serviceType];
  if (!service) return { error: "Service non disponible." };
  const fullName = clean(input.full_name, 160);
  if (fullName.length < 2) return { error: "Nom et prénom obligatoires." };
  const digits = clean(input.phone, 30).replace(/\D/g, "");
  const local = digits.startsWith("225") ? digits.slice(3) : digits;
  const phone = /^(01|05|07)\d{8}$/.test(local) ? `+225${local}` : null;
  const email = clean(input.email, 254).toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: "Une adresse e-mail valide est obligatoire." };
  const pathway = clean(input.pathway, 120);
  const targetExam = clean(input.target_exam, 160);
  if (serviceType === "registration" && targetExam.length < 2) return { error: "Précisez le concours ou la formation visé(e)." };
  const submittedSource = clean(input.lead_source, 30).toUpperCase();
  const leadSource = LEAD_SOURCES.has(submittedSource) ? submittedSource : "NON_IDENTIFIE";
  const leadSourceDetail = clean(input.lead_source_detail, 160);
  const utm = {
    utm_source: clean(input.utm_source, 120),
    utm_medium: clean(input.utm_medium, 120),
    utm_campaign: clean(input.utm_campaign, 160),
    campaign_code: clean(input.campaign_code, 120)
  };
  const details = {
    diploma: clean(input.diploma, 120),
    priority: clean(input.priority, 120),
    message: clean(input.message, 1200),
    consent_contact: input.consent_contact === true
  };
  if (!details.consent_contact) return { error: "Votre accord pour être recontacté est nécessaire." };
  return {
    service,
    row: {
      service_type: serviceType, full_name: fullName, ...(phone ? { phone } : {}), email,
      pathway: pathway || null, target_exam: targetExam || null, expected_amount: service.amount,
      details, request_status: "received", payment_status: "pending",
      lead_source_first: leadSource, lead_source_last: leadSource,
      lead_source_detail: leadSourceDetail || null,
      utm_source: utm.utm_source || null, utm_medium: utm.utm_medium || null,
      utm_campaign: utm.utm_campaign || null, campaign_code: utm.campaign_code || null
    },
    attribution: {
      source: leadSource, source_detail: leadSourceDetail || null, email, ...utm,
      captured_from: serviceType === "registration" ? "registration" : "service",
      consent_contact: true
    }
  };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (!ORIGINS.has(origin)) return new Response("Origine non autorisée.", { status: 403 });
  const headers = headersFor(origin);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return response(405, { ok: false, error: "Méthode non autorisée." }, headers);
  try {
    if (!PROJECT_URL || !PROJECT_URL.startsWith("https://")) throw new Error("PROJECT_URL_UNAVAILABLE");
    const raw = await req.text();
    if (new TextEncoder().encode(raw).length > 6000) return response(413, { ok: false, error: "Demande trop volumineuse." }, headers);
    let input: Record<string, unknown>;
    try { input = JSON.parse(raw || "{}"); } catch { return response(400, { ok: false, error: "Données invalides." }, headers); }
    if (clean(input.website, 200)) return response(202, { ok: true, message: "Demande reçue." }, headers);
    const checked = validate(input);
    if ("error" in checked) return response(400, { ok: false, error: checked.error }, headers);
    const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const limit = await rateLimit("diagnostic", `${forwarded}|${checked.row.email}`);
    if (!limit.allowed) return response(429, { ok: false, error: "Trop de demandes depuis cet accès. Réessayez plus tard." }, { ...headers, "Retry-After": String(limit.retryAfter) });
    const row = { ...checked.row, reference: reference() };
    const inserted = await db("candidate_service_requests", {
      method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row)
    });
    if (!inserted.ok) throw new Error(`SERVICE_REQUEST_INSERT_HTTP_${inserted.status}`);
    const records = await inserted.json();
    if (!records?.[0]?.id) throw new Error("SERVICE_REQUEST_ID_MISSING");
    const notificationBody = [
      "Nouvelle demande LS-PSYCHOPEDA",
      `Référence : ${row.reference}`,
      `Service : ${checked.service.label}`,
      `Nom : ${row.full_name}`,
      `E-mail : ${row.email}`,
      `Parcours : ${row.pathway || "Non précisé"}`,
      `Concours visé : ${row.target_exam || "Non précisé"}`,
      `Montant attendu : ${checked.service.amount} F CFA`,
      `Message : ${row.details.message || "Aucun"}`
    ].join("\n");
    const queued = await db("email_notification_outbox", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        event_type: "candidate_service_request",
        source_table: "candidate_service_requests",
        source_id: records[0].id,
        recipient_emails: ["ls-psychopeda.contact@gmail.com", "agnimeladouaikpajb8@gmail.com"],
        subject: `[LS-PSYCHOPEDA] ${checked.service.label} — ${row.reference}`,
        body_text: notificationBody,
        status: "pending"
      })
    });
    if (!queued.ok) {
      console.error("service request saved but notification queue failed", await queued.text());
      throw new Error("EMAIL_NOTIFICATION_QUEUE_FAILED");
    }
    const dispatchBase = PROJECT_URL.endsWith("/") ? PROJECT_URL.slice(0, -1) : PROJECT_URL;
    const dispatch = await fetch(`${dispatchBase}/functions/v1/dispatch-email-notifications`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: "{}" });
    if (!dispatch.ok) console.warn("email notification queued for retry", dispatch.status);
    if (row.service_type === "moteur_urgence") {
      try {
        const now = encodeURIComponent(new Date().toISOString());
        const campaignsResponse = await db(`urgent_engine_campaigns?is_active=eq.true&starts_at=lte.${now}&ends_at=gt.${now}&select=id&order=created_at.desc&limit=1`);
        if (campaignsResponse.ok) {
          const campaigns = await campaignsResponse.json();
          if (campaigns[0]?.id) {
            await db("urgent_engine_reservations", {
              method: "POST", headers: { Prefer: "return=minimal" },
              body: JSON.stringify({ campaign_id: campaigns[0].id, service_request_id: records[0].id })
            });
          }
        }
      } catch { /* the request remains valid; reservation is reviewed separately */ }
    }
    try {
      await db("prospect_attribution_events", {
        method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ ...(row.phone ? { phone: row.phone } : {}), email: row.email, ...checked.attribution })
      });
    } catch { /* attribution is non-blocking */ }
    return response(201, {
      ok: true, reference: row.reference, service: checked.service.label,
      expected_amount: checked.service.amount,
      message: "Demande enregistrée. La Direction doit encore examiner votre dossier. Cette confirmation ne vaut ni inscription validée ni paiement reçu."
    }, headers);
  } catch (error) {
    console.error("submit-service-request failed:", error instanceof Error ? error.message : "UNKNOWN");
    return response(503, { ok: false, error: "Enregistrement indisponible. Réessayez ou contactez la Direction." }, headers);
  }
});

```

---

## dispatch-email-notifications (version 2; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=(Deno.env.get("SUPABASE_URL")??"").replace(/\/$/,"");
function serverKey():string{
 const raw=Deno.env.get("SUPABASE_SECRET_KEYS");
 if(raw){try{const p=JSON.parse(raw);const v=p.default??Object.values(p)[0];if(typeof v==="string"&&v.length>20)return v;}catch{}}
 const explicit=Deno.env.get("SUPABASE_SECRET_KEY");if(explicit)return explicit;
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(legacy)return legacy;
 throw new Error("SERVER_KEY_UNAVAILABLE");
}
const KEY=serverKey();
function reply(status:number,body:Record<string,unknown>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});}
async function db(path:string,init:RequestInit={}){const h=new Headers(init.headers);h.set("apikey",KEY);h.set("Content-Type","application/json");if(!KEY.startsWith("sb_secret_"))h.set("Authorization",`Bearer ${KEY}`);return fetch(`${BASE}/rest/v1/${path}`,{...init,headers:h});}
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."});
 const suppliedKey=req.headers.get("apikey")??"";
 const authorization=req.headers.get("authorization")??"";
 if(suppliedKey!==KEY||authorization!==`Bearer ${KEY}`)return reply(401,{ok:false,error:"Accès interne uniquement."});
 const apiKey=Deno.env.get("RESEND_API_KEY")??"";
 const from=Deno.env.get("RESEND_FROM_EMAIL")??"";
 if(!apiKey||!from)return reply(503,{ok:false,error:"Fournisseur d’e-mail non configuré. Les notifications restent en attente dans la file sécurisée."});
 try{
  const pending=await db("email_notification_outbox?status=in.(pending,failed)&attempt_count=lt.5&select=id,recipient_emails,subject,body_text,attempt_count&order=created_at.asc&limit=20");
  if(!pending.ok)throw new Error("OUTBOX_READ_FAILED");
  const items=await pending.json();let sent=0,failed=0;
  for(const item of items){
   const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":`Bearer ${apiKey}`,"Content-Type":"application/json"},body:JSON.stringify({from,to:item.recipient_emails,subject:item.subject,text:item.body_text})});
   if(response.ok){
    const update=await db(`email_notification_outbox?id=eq.${encodeURIComponent(item.id)}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"sent",sent_at:new Date().toISOString(),attempt_count:Number(item.attempt_count||0)+1,last_error:null})});
    if(!update.ok)throw new Error("OUTBOX_SENT_UPDATE_FAILED");
    sent++;
   }else{
    const detail=(await response.text()).slice(0,500);
    await db(`email_notification_outbox?id=eq.${encodeURIComponent(item.id)}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"failed",attempt_count:Number(item.attempt_count||0)+1,last_error:`RESEND_${response.status}: ${detail}`})});
    failed++;
   }
  }
  return reply(200,{ok:true,processed:items.length,sent,failed});
 }catch(error){console.error("dispatch-email-notifications",error instanceof Error?error.message:"UNKNOWN");return reply(503,{ok:false,error:"Envoi des notifications momentanément indisponible."});}
});
```