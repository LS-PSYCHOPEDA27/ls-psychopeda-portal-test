import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") ?? "";
function serverKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      const candidate = parsed.default ?? Object.values(parsed)[0];
      if (typeof candidate === "string" && candidate.length > 20) return candidate;
    } catch { /* try legacy variables */ }
  }
  const legacy = Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (legacy.length > 20) return legacy;
  throw new Error("SERVER_KEY_UNAVAILABLE");
}
const SERVICE_KEY = serverKey();
const PUBLIC_KEY = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const RATE_LIMIT_PEPPER = Deno.env.get("RATE_LIMIT_PEPPER") ?? SERVICE_KEY;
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

    const profileResponse = await adminFetch(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,phone,role,roles&limit=1`);
    if (!profileResponse.ok) throw new Error("PROFILE_LOOKUP_FAILED");
    const profile = (await profileResponse.json())[0];
    if (!profile || !(Array.isArray(profile.roles) ? profile.roles.includes("candidate") : profile.role === "candidate")) return json(403, { ok: false, error: "Compte candidat requis." }, headers);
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
    if (!queued.ok) console.error("diagnostic saved but notification queue failed", await queued.text());
    if (queued.ok) {
      const dispatchBase = PROJECT_URL.endsWith("/") ? PROJECT_URL.slice(0, -1) : PROJECT_URL;
      const dispatch = await fetch(`${dispatchBase}/functions/v1/dispatch-email-notifications`, { method: "POST", headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" }, body: "{}" });
      if (!dispatch.ok) console.warn("diagnostic notification queued for retry", dispatch.status);
    }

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
