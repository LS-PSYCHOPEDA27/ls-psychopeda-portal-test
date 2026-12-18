import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const SERVICE = Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PUBLIC = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const ORIGINS = new Set(["https://ls-psychopeda27.github.io", "http://localhost:4173", "http://127.0.0.1:4173"]);

function cors(origin: string) {
  if (!ORIGINS.has(origin)) return null;
  return { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey", "Access-Control-Allow-Methods": "GET, OPTIONS", "Vary": "Origin" };
}
function reply(status: number, body: Record<string, unknown>, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers } });
}
async function db(path: string) {
  if (!BASE.startsWith("https://") || !SERVICE) throw new Error("SERVER_CONFIG_MISSING");
  const headers = new Headers({ apikey: SERVICE, "Content-Type": "application/json" });
  if (!SERVICE.startsWith("sb_secret_")) headers.set("Authorization", "Bearer " + SERVICE);
  return fetch(BASE + "/rest/v1/" + path, { headers });
}
async function authenticate(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { ok: false as const, status: 401, error: "Connectez-vous avec votre adresse e-mail et votre mot de passe." };
  if (!PUBLIC) throw new Error("PUBLIC_CONFIG_MISSING");
  const response = await fetch(BASE + "/auth/v1/user", { headers: { apikey: PUBLIC, Authorization: "Bearer " + token } });
  if (!response.ok) return { ok: false as const, status: 401, error: "Session invalide ou expirée." };
  const user = await response.json();
  if (!user?.id || typeof user.email !== "string" || !user.email_confirmed_at) return { ok: false as const, status: 403, error: "Vérifiez votre adresse e-mail avant d’accéder aux exercices." };
  const profileResponse = await db("profiles?id=eq." + encodeURIComponent(user.id) + "&select=id,role,roles,access_mode&limit=1");
  if (!profileResponse.ok) throw new Error("PROFILE_LOOKUP_FAILED");
  const profile = (await profileResponse.json())[0];
  const roles = Array.isArray(profile?.roles) ? profile.roles : [profile?.role];
  if (!profile || !roles.includes("candidate") || profile.access_mode !== "active") return { ok: false as const, status: 403, error: "Accès réservé aux comptes candidats actifs." };
  return { ok: true as const, user };
}

Deno.serve(async (req: Request) => {
  const headers = cors(req.headers.get("origin") ?? "");
  if (!headers) return new Response("Origine non autorisée.", { status: 403 });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "GET") return reply(405, { ok: false, error: "Méthode non autorisée." }, headers);
  try {
    const today = new Date().toISOString().slice(0, 10);
    const result = await db("daily_exercises?exercise_date=eq." + today + "&is_published=eq.true&select=id,exercise_date,subject,title,question,options,position&order=subject.asc,position.asc");
    if (!result.ok) throw new Error("DAILY_EXERCISE_LIST_FAILED");
    return reply(200, { ok: true, exercise_date: today, exercises: await result.json() }, headers);
  } catch (error) {
    console.error("daily-exercise-list", error instanceof Error ? error.message : "UNKNOWN");
    return reply(503, { ok: false, error: "Les exercices attendent la migration et la publication des contenus." }, headers);
  }
});
