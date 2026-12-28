import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SECRET_KEY")
  ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  ?? "";
const SECRET = Deno.env.get("DAILY_EXERCISE_HMAC_SECRET")
  ?? SERVICE
  ?? "";
const ORIGIN = "https://ls-psychopeda27.github.io";
const VISITOR_TOKEN_TTL_SECONDS = 24 * 60 * 60;

function reply(status: number, body: Record<string, unknown>, origin: string, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "Content-Type, apikey, Authorization",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Vary": "Origin",
      ...extraHeaders,
    },
  });
}

async function sign(value: string) {
  if (SECRET.length < 32) throw new Error("SIGNING_SECRET_MISSING");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value),
  );
  return Array.from(
    new Uint8Array(signature),
    (value) => value.toString(16).padStart(2, "0"),
  ).join("");
}

function normalizeClientIp(raw: string): string | null {
  const value = raw.trim();
  if (!value || value.length > 64 || value.includes(",") || value.split("").some(ch => ch.charCodeAt(0) <= 32)) return null;
  if (value.includes(":")) {
    try {
      const parsed = new URL(`http://[${value}]/`);
      if (parsed.hostname.startsWith("[") && parsed.port === "" && parsed.pathname === "/") {
        return parsed.hostname.slice(1, -1).toLowerCase();
      }
    } catch {}
    return null;
  }
  const parts = value.split(".");
  if (parts.length !== 4 || parts.some(part =>
    part.length < 1 || part.length > 3
    || part.split("").some(ch => ch < "0" || ch > "9")
    || Number(part) > 255
  )) return null;
  return parts.map(part => String(Number(part))).join(".");
}
async function consumeTokenRateLimit(req: Request) {
  const ip = normalizeClientIp(req.headers.get("cf-connecting-ip") ?? "");
  if (!ip) return { allowed: false, ipAvailable: false, retryAfter: 0 };
  if (!BASE.startsWith("https://") || !SERVICE) throw new Error("RATE_LIMIT_SERVER_CONFIG_MISSING");
  const userAgent = (req.headers.get("user-agent") ?? "").slice(0, 512);
  const ipHash = await sign("daily-exercise-visitor-ip:" + ip);
  const deviceHash = await sign("daily-exercise-visitor-device:" + ip + "|" + userAgent);
  const headers: Record<string, string> = {
    apikey: SERVICE,
    "Content-Type": "application/json",
  };
  if (!SERVICE.startsWith("sb_secret_")) headers.Authorization = `Bearer ${SERVICE}`;
  const base = BASE.endsWith("/") ? BASE.slice(0, -1) : BASE;
  const response = await fetch(
    `${base}/rest/v1/rpc/consume_daily_exercise_visitor_token_rate_limit`,
    { method: "POST", headers, body: JSON.stringify({ p_ip_hash: ipHash, p_device_hash: deviceHash }) },
  );
  if (!response.ok) throw new Error("VISITOR_RATE_LIMIT_LOOKUP_FAILED");
  const payload = await response.json();
  const result = Array.isArray(payload) ? payload[0] : payload;
  if (typeof result?.allowed !== "boolean") throw new Error("VISITOR_RATE_LIMIT_BAD_RESPONSE");
  return {
    allowed: result.allowed,
    ipAvailable: true,
    retryAfter: Math.max(1, Number(result.retry_after_seconds) || 3600),
  };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (origin !== ORIGIN) {
    return new Response("Origine non autorisée.", { status: 403 });
  }

  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "Content-Type, apikey, Authorization",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Vary": "Origin",
      },
    });
  }

  if (req.method !== "GET") {
    return reply(405, { ok: false, error: "Méthode non autorisée." }, origin);
  }

  try {
    const limit = await consumeTokenRateLimit(req);
    if (!limit.ipAvailable) {
      return reply(503, {
        ok: false,
        error: "Connexion réseau non vérifiable. Réessayez depuis le site officiel.",
      }, origin);
    }
    if (!limit.allowed) {
      return reply(429, {
        ok: false,
        error: "Trop de créations d’identités visiteur depuis cette connexion. Réessayez plus tard.",
        retry_after_seconds: limit.retryAfter,
      }, origin, { "Retry-After": String(limit.retryAfter) });
    }

    const id = crypto.randomUUID();
    const expiresAt = Math.floor(Date.now() / 1000) + VISITOR_TOKEN_TTL_SECONDS;
    const expiry = String(expiresAt);
    const signature = await sign(id + "." + expiry);

    return reply(200, {
      ok: true,
      visitor_token: id + "." + expiry + "." + signature,
      expires_at: expiresAt,
    }, origin);
  } catch (error) {
    console.error(
      "daily-exercise-visitor",
      error instanceof Error ? error.message : "UNKNOWN",
    );
    return reply(503, {
      ok: false,
      error: "Identité visiteur indisponible.",
    }, origin);
  }
});
