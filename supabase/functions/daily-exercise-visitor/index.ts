import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SECRET = Deno.env.get("DAILY_EXERCISE_HMAC_SECRET")
  ?? Deno.env.get("SUPABASE_SECRET_KEY")
  ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  ?? "";
const ORIGIN = "https://ls-psychopeda27.github.io";
const VISITOR_TOKEN_TTL_SECONDS = 24 * 60 * 60;

function reply(status: number, body: Record<string, unknown>, origin: string) {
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
