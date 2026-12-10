import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const ORIGINS = new Set(["https://ls-psychopeda27.github.io", "http://localhost:4173", "http://127.0.0.1:4173"]);
function serverKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) { try { const parsed = JSON.parse(raw); const value = parsed.default ?? Object.values(parsed)[0]; if (typeof value === "string" && value.length > 20) return value; } catch {} }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  throw new Error("SERVER_KEY_UNAVAILABLE");
}
const KEY = serverKey();
function reply(status: number, body: Record<string, unknown>, headers: HeadersInit) {
  return new Response(JSON.stringify(body), { status, headers });
}
function cors(origin: string) {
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
function normalizePhone(value: unknown): string {
  const digits = String(value ?? "").replace(/\D/g, "");
  const local = digits.startsWith("225") ? digits.slice(3) : digits;
  if (!/^(01|05|07)\d{8}$/.test(local)) throw new Error("PHONE_INVALID");
  return `+225${local}`;
}
async function db(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("apikey", KEY);
  headers.set("Content-Type", "application/json");
  if (!KEY.startsWith("sb_secret_")) headers.set("Authorization", `Bearer ${KEY}`);
  return fetch(`${BASE}/rest/v1/${path}`, { ...init, headers });
}
async function rateLimit(scope: string, identifier: string, windowSeconds: number, limit: number) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${scope}|${identifier}|${KEY}`));
  const hash = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
  const result = await db("rpc/consume_payment_rate_limit", {
    method: "POST",
    body: JSON.stringify({ p_scope: "diagnostic", p_key_hash: hash, p_window_seconds: windowSeconds, p_limit: limit })
  });
  if (!result.ok) throw new Error("RATE_LIMIT_BACKEND_FAILED");
  const payload = await result.json();
  const row = Array.isArray(payload) ? payload[0] : payload;
  return { allowed: row?.allowed === true, retry: Number(row?.retry_after_seconds || windowSeconds) };
}
async function eligible(phone: string): Promise<boolean> {
  const profiles = await db(`profiles?phone=eq.${encodeURIComponent(phone)}&select=id,role&limit=5`);
  if (!profiles.ok) throw new Error("PROFILE_LOOKUP_FAILED");
  const existing = await profiles.json();
  if (existing.some((profile: { role?: string }) => profile.role === "candidate")) return true;

  const requests = await db(`candidate_service_requests?service_type=eq.registration&phone=eq.${encodeURIComponent(phone)}&request_status=in.(received,in_review,completed)&select=id&limit=1`);
  if (!requests.ok) throw new Error("PREREGISTRATION_LOOKUP_FAILED");
  return (await requests.json()).length > 0;
}
async function authRequest(path: string, body: unknown, publishableKey: string) {
  return fetch(`${BASE}/auth/v1/${path}`, {
    method: "POST",
    headers: { "apikey": publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}
Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin") ?? "";
  if (!ORIGINS.has(origin)) return new Response("Origine non autorisée.", { status: 403 });
  const headers = cors(origin);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, { ok: false, error: "Méthode non autorisée." }, headers);
  try {
    if (!BASE.startsWith("https://")) throw new Error("PROJECT_URL_UNAVAILABLE");
    const publicKey = request.headers.get("apikey") ?? "";
    if (!publicKey || publicKey.length < 20) return reply(401, { ok: false, error: "Configuration client invalide." }, headers);
    const raw = await request.text();
    if (raw.length > 4096) return reply(413, { ok: false, error: "Demande trop volumineuse." }, headers);
    let input: Record<string, unknown>;
    try { input = JSON.parse(raw); } catch { return reply(400, { ok: false, error: "Données invalides." }, headers); }
    const phone = normalizePhone(input.phone);
    const password = String(input.password ?? "");
    const displayName = String(input.display_name ?? "").trim().replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 120);
    if (password.length < 10 || password.length > 128 || displayName.length < 2) return reply(400, { ok: false, error: "Vérifiez les informations saisies." }, headers);

    const phoneLimit = await rateLimit("otp-phone", phone, 900, 5);
    const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
    const ipLimit = ip ? await rateLimit("otp-ip", ip, 900, 20) : { allowed: true, retry: 900 };
    if (!phoneLimit.allowed || !ipLimit.allowed) {
      return reply(429, { ok: false, error: "Trop de demandes de code. Réessayez plus tard." }, { ...headers, "Retry-After": String(Math.max(phoneLimit.retry, ipLimit.retry)) });
    }

    // The browser always receives the same accepted response, whether or not a matching dossier exists.
    // The eligibility result is never returned to the caller.
    const isEligible = await eligible(phone);
    if (!isEligible) {
      return reply(202, { ok: true, accepted: true, session: null, message: "Si votre numéro correspond à un dossier admissible, un code SMS sera envoyé. Vérifiez également votre dossier auprès de la Direction." }, headers);
    }

    const signup = await authRequest("signup", { phone, password, data: { display_name: displayName } }, publicKey);
    if (signup.ok) {
      const data = await signup.json();
      return reply(202, { ok: true, accepted: true, session: data?.session ?? null, message: "Si votre numéro correspond à un dossier admissible, un code SMS sera envoyé." }, headers);
    }

    const signupError = await signup.clone().json().catch(() => ({}));
    const errorText = String(signupError?.msg ?? signupError?.message ?? signupError?.error_description ?? "");
    if (/already registered|already been registered|user already exists/i.test(errorText)) {
      const otp = await authRequest("otp", { phone, create_user: false }, publicKey);
      if (!otp.ok) {
        console.error("request-candidate-otp existing-account OTP failed:", otp.status);
        throw new Error("OTP_PROVIDER_FAILED");
      }
      return reply(202, { ok: true, accepted: true, session: null, existing_account: true, message: "Si votre numéro correspond à un dossier admissible, un code SMS sera envoyé." }, headers);
    }
    console.error("request-candidate-otp signup failed:", signup.status, errorText.slice(0, 180));
    throw new Error("OTP_PROVIDER_FAILED");
  } catch (error) {
    const code = error instanceof Error ? error.message : "UNKNOWN";
    console.error("request-candidate-otp:", code);
    if (code === "PHONE_INVALID") return reply(400, { ok: false, error: "Saisissez un numéro ivoirien valide." }, headers);
    return reply(503, { ok: false, error: "Le service de vérification est momentanément indisponible. Réessayez plus tard." }, headers);
  }
});
