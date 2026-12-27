import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE = Deno.env.get("SUPABASE_URL") ?? "";
const ORIGINS = new Set([
  "https://ls-psychopeda27.github.io",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
]);

function serverKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      const value = parsed.default ?? Object.values(parsed)[0];
      if (typeof value === "string" && value.length > 20) return value;
    } catch {
      throw new Error("SUPABASE_SECRET_KEYS_INVALID_JSON");
    }
  }
  const legacy = Deno.env.get("SUPABASE_SECRET_KEY")
    || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  throw new Error("SERVER_KEY_UNAVAILABLE");
}

function reply(status: number, body: Record<string, unknown>, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  });
}

async function getAdmin(token: string, key: string) {
  const userResponse = await fetch(`${BASE}/auth/v1/user`, {
    headers: { apikey: key, Authorization: `Bearer ${token}` },
  });
  if (!userResponse.ok) return null;
  const user = await userResponse.json();
  if (!user?.id) return null;

  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_secret_")) headers.Authorization = `Bearer ${key}`;
  const profileResponse = await fetch(
    `${BASE}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role,roles&limit=1`,
    { headers },
  );
  if (!profileResponse.ok) throw new Error("ADMIN_PROFILE_LOOKUP_FAILED");
  const profile = (await profileResponse.json())[0];
  const roles = Array.isArray(profile?.roles) ? profile.roles : [profile?.role];
  return roles.includes("admin") ? user : null;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (!ORIGINS.has(origin)) return new Response("Origine non autorisée.", { status: 403 });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  } });
  if (req.method !== "POST") return reply(405, { ok: false, error: "POST requis." }, origin);

  try {
    if (!BASE.startsWith("https://")) throw new Error("PROJECT_URL_UNAVAILABLE");
    const authorization = req.headers.get("authorization") ?? "";
    const token = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
    if (!token) return reply(401, { ok: false, error: "Session administrateur requise." }, origin);

    const key = serverKey();
    const admin = await getAdmin(token, key);
    if (!admin) return reply(403, { ok: false, error: "Accès réservé à la Direction." }, origin);

    const apiKey = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("RESEND_FROM_EMAIL");
    if (!apiKey || !from) {
      return reply(503, { ok: false, error: "Service d’envoi non configuré." }, origin);
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: ["lspsychopeda.contact@gmail.com"],
        subject: "Test technique LS-PSYCHOPEDA",
        text: "Ceci est un e-mail de test technique de LS-PSYCHOPEDA (environnement TEST). Aucun compte candidat ni aucune notification en attente n'ont été traités.",
      }),
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return reply(502, { ok: false, error: result?.message ?? "Resend a refusé la demande." }, origin);
    }
    return reply(200, { ok: true, message: "Demande d’envoi acceptée par Resend.", emailId: result?.id ?? null }, origin);
  } catch (error) {
    console.error("resend-smoke-test", error instanceof Error ? error.message : "UNKNOWN");
    return reply(503, { ok: false, error: "Test d’envoi indisponible." }, origin);
  }
});