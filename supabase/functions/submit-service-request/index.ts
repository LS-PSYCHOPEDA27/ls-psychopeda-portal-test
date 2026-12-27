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
  const explicit = Deno.env.get("SUPABASE_SECRET_KEY");
  if (explicit) return explicit;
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
        recipient_emails: ["lspsychopeda.contact@gmail.com", "agnimeladouaikpajb8@gmail.com"],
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
    try {
      const dispatch = await fetch(`${dispatchBase}/functions/v1/dispatch-email-notifications`, {
        method: "POST",
        headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: "{}"
      });
      if (!dispatch.ok) console.warn("email notification queued for retry", dispatch.status);
    } catch (dispatchError) {
      console.warn("email dispatcher unreachable; notification remains queued", dispatchError instanceof Error ? dispatchError.message : "UNKNOWN");
    }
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
