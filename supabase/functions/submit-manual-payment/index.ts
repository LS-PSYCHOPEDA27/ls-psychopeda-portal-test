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
async function proofObjectExists(userId: string, proofPath: string): Promise<boolean> {
  const projectRef = new URL(BASE).hostname.split(".")[0];
  const bucket = Deno.env.get("PAYMENT_PROOF_BUCKET")
    ?? (projectRef === "gsjuduwnqnrpaxrekiwc" ? "ls-payment-proofs" : "payment-proofs");
  if (!proofPath.startsWith(`${userId}/`)) return false;
  const encodedPath = proofPath.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`${BASE.replace(/\/$/, "")}/storage/v1/object/info/${encodeURIComponent(bucket)}/${encodedPath}`, {
    headers: KEY.startsWith("sb_secret_") ? { apikey: KEY } : { apikey: KEY, Authorization: `Bearer ${KEY}` },
  });
  return response.ok;
}
function normalizePhone(input:unknown) { const d=String(input??"").replace(/\D/g,""); const n=d.startsWith("225")?d.slice(3):d; if(!/^(01|05|07)\d{8}$/.test(n)) throw new Error("PHONE_INVALID"); return `+225${n}`; }
async function rateLimit(uid:string) { const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(`create_payment|${uid}|${KEY}`)); const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join(""); const r=await db("rpc/consume_payment_rate_limit",{method:"POST",body:JSON.stringify({p_scope:"create_payment",p_key_hash:hash,p_window_seconds:3600,p_limit:10})}); if(!r.ok) throw new Error("RATE_LIMIT_FAILED"); const j=await r.json(); const row=Array.isArray(j)?j[0]:j; return {allowed:row?.allowed===true,retry:Number(row?.retry_after_seconds||3600)}; }

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REF=/^[A-Za-z0-9][A-Za-z0-9._/-]{2,99}$/;
const services:any={
 inscription:{label:"Inscription",amount:2000,type:"inscription",needsInscription:true},
 scolarite:{label:"Scolarité",type:"tuition",needsInscription:true,dynamic:true},
 auscultation:{label:"Auscultation",amount:1000,type:"auscultation",needsDiagnostic:true},
 plan_cadenas:{label:"PLAN-CADENAS",amount:1000,type:"other",requestType:"plan_cadenas"},
 moteur_urgence:{label:"Moteur d’urgence",amount:1000,type:"other",requestType:"moteur_urgence"},
 coffre_fort:{label:"Coffre-fort",amount:1000,type:"coffre_fort",requestType:"coffre_fort"},
 guides_premium:{label:"Guides Premium",amount:5000,type:"guides_premium",requestType:"premium_guide"}
};
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin")??"";if(!ORIGINS.has(origin))return new Response("Origine non autorisée.",{status:403});
 const h=headers(origin);if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);
 try{
  if(!BASE.startsWith("https://"))throw new Error("PROJECT_URL_UNAVAILABLE");
  const raw=await req.text();if(new TextEncoder().encode(raw).length>6000)return reply(413,{ok:false,error:"Requête trop volumineuse."},h);
  let b:any;try{b=JSON.parse(raw||"{}")}catch{return reply(400,{ok:false,error:"Données invalides."},h)}
  const token=(req.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return reply(401,{ok:false,error:"Connexion candidat requise."},h);
  const user=await authUser(token);if(!user?.id||!UUID.test(user.id))return reply(401,{ok:false,error:"Session invalide."},h);if(!user.email_confirmed_at||typeof user.email!=="string")return reply(403,{ok:false,error:"Vérification de l’adresse e-mail obligatoire."},h);
  const service=services[String(b.service_code||"")];if(!service)return reply(400,{ok:false,error:"Service non disponible."},h);
  const amount=Number(b.amount??service.amount);if(!Number.isSafeInteger(amount)||(service.amount!==undefined&&amount!==service.amount)||(service.dynamic&&!(amount>0&&amount<=250000)))return reply(400,{ok:false,error:"Montant invalide."},h);
  const method=String(b.method||"");if(!["manual","wave","mtn_momo","orange_money"].includes(method))return reply(400,{ok:false,error:"Moyen de paiement invalide."},h);
  const ref=String(b.reference||"").trim();if(!REF.test(ref))return reply(400,{ok:false,error:"Référence de transaction invalide."},h);
  const proof=String(b.proof_path||"");if(!new RegExp("^"+user.id+"/[0-9a-f-]{36}\\.(pdf|png|jpg|jpeg)$","i").test(proof))return reply(400,{ok:false,error:"Chemin de justificatif invalide."},h);
  if(!(await proofObjectExists(user.id,proof)))return reply(400,{ok:false,error:"Justificatif introuvable dans le stockage privé. Téléversez-le à nouveau."},h);
  const diagnosticId=String(b.diagnostic_request_id||"");const serviceId=String(b.service_request_id||"");const inscriptionId=String(b.inscription_id||"");
  if(service.needsDiagnostic&&!UUID.test(diagnosticId))return reply(400,{ok:false,error:"Créez d’abord votre demande d’Auscultation."},h);
  if(service.requestType&&!UUID.test(serviceId))return reply(400,{ok:false,error:"Créez d’abord une demande pour ce service."},h);
  if(service.needsInscription&&!UUID.test(inscriptionId))return reply(400,{ok:false,error:"Sélectionnez votre inscription."},h);
  if(!service.needsDiagnostic&&diagnosticId||!service.requestType&&serviceId||!service.needsInscription&&inscriptionId)return reply(400,{ok:false,error:"Association de demande incohérente."},h);
  const profileRes=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,display_name,phone,role,roles&limit=1`);if(!profileRes.ok)throw new Error("PROFILE_LOOKUP_FAILED");const profile=(await profileRes.json())[0];
  if(!profile||!(Array.isArray(profile.roles)?profile.roles.includes("candidate"):profile.role==="candidate"))return reply(403,{ok:false,error:"Compte candidat requis."},h);
  const email=String(user.email).trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))return reply(403,{ok:false,error:"Adresse e-mail du compte invalide."},h);if(profile.email&&String(profile.email).trim().toLowerCase()!==email)return reply(403,{ok:false,error:"L’adresse e-mail du profil ne correspond pas au compte connecté."},h);
  const duplicate=await db(`payments?reference=eq.${encodeURIComponent(ref)}&select=id,user_id,amount,status,payment_type,service_code,service_request_id,inscription_id&limit=1`);if(!duplicate.ok)throw new Error("DUPLICATE_CHECK_FAILED");
  const old=(await duplicate.json())[0];if(old){if(old.user_id===user.id&&old.amount===amount&&old.payment_type===service.type&&old.service_code===b.service_code&&old.status==="pending")return reply(200,{ok:true,duplicate:true,message:"Cette déclaration est déjà en attente de vérification."},h);return reply(409,{ok:false,error:"Cette référence est déjà utilisée."},h)}
  if(diagnosticId){const d=await db(`diagnostic_requests?id=eq.${encodeURIComponent(diagnosticId)}&user_id=eq.${encodeURIComponent(user.id)}&select=id,payment_status,request_status&limit=1`);if(!d.ok)throw new Error("DIAGNOSTIC_LOOKUP_FAILED");const row=(await d.json())[0];if(!row||!["pending","rejected"].includes(row.payment_status)||["cancelled","completed"].includes(row.request_status))return reply(409,{ok:false,error:"Demande d’Auscultation introuvable ou clôturée."},h)}
  if(inscriptionId){const i=await db(`inscriptions?id=eq.${encodeURIComponent(inscriptionId)}&user_id=eq.${encodeURIComponent(user.id)}&select=id,status,tuition_due,registration_fee&limit=1`);if(!i.ok)throw new Error("INSCRIPTION_LOOKUP_FAILED");const row=(await i.json())[0];if(!row||!["pending","approved"].includes(row.status))return reply(409,{ok:false,error:"Inscription introuvable ou non éligible."},h);
   if(b.service_code==="inscription"&&Number(row.registration_fee)!==amount)return reply(409,{ok:false,error:"Montant des frais d’inscription incohérent."},h);
   if(b.service_code==="scolarite"){if(row.status!=="approved"||!Number.isSafeInteger(Number(row.tuition_due))||Number(row.tuition_due)<=0)return reply(409,{ok:false,error:"La scolarité attend l’approbation du dossier et la fixation du montant."},h);const ps=await db(`payments?user_id=eq.${encodeURIComponent(user.id)}&inscription_id=eq.${encodeURIComponent(inscriptionId)}&payment_type=eq.tuition&status=eq.confirmed&select=amount`);if(!ps.ok)throw new Error("PAYMENT_TOTAL_FAILED");const paid=(await ps.json()).reduce((s:number,x:any)=>s+Number(x.amount||0),0);const remaining=Number(row.tuition_due)-paid;const allowed=paid===0?[Math.ceil(Number(row.tuition_due)/2),Number(row.tuition_due)]:[remaining];if(remaining<=0||!allowed.includes(amount))return reply(409,{ok:false,error:`Montant non conforme. Reste à payer : ${Math.max(0,remaining)} F CFA.`},h)}
  }
  if(serviceId){const s=await db(`candidate_service_requests?id=eq.${encodeURIComponent(serviceId)}&service_type=eq.${encodeURIComponent(service.requestType)}&email=eq.${encodeURIComponent(email)}&payment_status=in.(pending,rejected)&request_status=in.(received,in_review)&select=id,expected_amount&limit=1`);if(!s.ok)throw new Error("SERVICE_LOOKUP_FAILED");const row=(await s.json())[0];if(!row||Number(row.expected_amount)!==amount)return reply(409,{ok:false,error:"Demande de service introuvable ou montant incohérent."},h)}
  const limit=await rateLimit(user.id);if(!limit.allowed)return reply(429,{ok:false,error:"Trop de déclarations de paiement. Réessayez plus tard."},{...h,"Retry-After":String(limit.retry)});
  const row:any={user_id:user.id,amount,method,reference:ref,status:"pending",payment_type:service.type,service_code:b.service_code,service_label:service.label,proof_path:proof,submitted_at:new Date().toISOString()};
  if(diagnosticId)row.diagnostic_request_id=diagnosticId;if(serviceId)row.service_request_id=serviceId;if(inscriptionId)row.inscription_id=inscriptionId;
  const inserted=await db("payments",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify(row)});
  if(!inserted.ok){const detail=await inserted.text();if(inserted.status===409||detail.includes("payments_reference_key"))return reply(409,{ok:false,error:"Référence déjà enregistrée."},h);console.error("payment insert",detail);throw new Error("PAYMENT_INSERT_FAILED")}
  const records=await inserted.json();if(!records?.[0]?.id)throw new Error("PAYMENT_ID_MISSING");
  const queued=await db("email_notification_outbox",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({event_type:"candidate_manual_payment_submission",source_table:"payments",source_id:records[0].id,recipient_emails:["ls-psychopeda.contact@gmail.com","agnimeladouaikpajb8@gmail.com"],subject:`[LS-PSYCHOPEDA] Justificatif de paiement reçu — ${ref}`,body_text:[`E-mail candidat : ${email}`,`Service : ${service.label}`,`Montant : ${amount} F CFA`,`Moyen : ${method}`,`Référence : ${ref}`].join("\n"),status:"pending"})});if(!queued.ok) console.error("payment saved but notification queue failed",await queued.text());
  if(queued.ok){const dispatchBase=BASE.endsWith("/")?BASE.slice(0,-1):BASE;const dispatch=await fetch(`${dispatchBase}/functions/v1/dispatch-email-notifications`,{method:"POST",headers:{apikey:KEY,Authorization:`Bearer ${KEY}`,"Content-Type":"application/json"},body:"{}"});if(!dispatch.ok)console.warn("manual payment notification queued for retry",dispatch.status);}
  return reply(201,{ok:true,payment:{id:records[0].id,reference:ref,amount,status:"pending"},message:"Justificatif transmis. Le paiement attend la vérification de la Direction ; aucun accès n’est débloqué à ce stade."},h);
 }catch(e){console.error("submit-manual-payment",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Transmission impossible. Aucun accès n’a été débloqué."},h)}
});