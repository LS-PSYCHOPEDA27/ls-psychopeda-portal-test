import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SECRET_KEY")
  ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PUBLIC = Deno.env.get("SUPABASE_PUBLISHABLE_KEY")
  ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const ALLOWED_ORIGINS = new Set(["https://ls-psychopeda27.github.io"]);

function cors(origin: string) {
  if (!ALLOWED_ORIGINS.has(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin"
  };
}
function reply(status: number, body: Record<string, unknown>, headers: Record<string,string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers
    }
  });
}
async function db(path: string, init: RequestInit = {}) {
  if (!BASE.startsWith("https://") || !SERVICE) throw new Error("SERVER_CONFIG_MISSING");
  const headers = new Headers(init.headers);
  headers.set("apikey", SERVICE);
  headers.set("Content-Type", "application/json");
  if (!SERVICE.startsWith("sb_secret_")) headers.set("Authorization", `Bearer ${SERVICE}`);
  return fetch(`${BASE.replace(/\\/$/, "")}/rest/v1/${path}`, { ...init, headers });
}
async function requireAdmin(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer\\s+(.+)$/i)?.[1];
  if (!token) return { ok: false as const, status: 401, error: "Session administrateur requise." };
  if (!PUBLIC || !BASE.startsWith("https://")) throw new Error("AUTH_CONFIG_MISSING");
  const who = await fetch(`${BASE.replace(/\\/$/, "")}/auth/v1/user`, {
    headers: { apikey: PUBLIC, Authorization: `Bearer ${token}` }
  });
  if (!who.ok) return { ok: false as const, status: 401, error: "Session invalide." };
  const user = await who.json();
  if (!user?.id) return { ok: false as const, status: 401, error: "Utilisateur non authentifié." };
  const p = await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role,roles&limit=1`);
  if (!p.ok) throw new Error("ADMIN_ROLE_LOOKUP_FAILED");
  const profile = (await p.json())?.[0];
  const isAdmin = profile?.role === "admin" || (Array.isArray(profile?.roles) && profile.roles.includes("admin"));
  if (!isAdmin) return { ok: false as const, status: 403, error: "Droits administrateur requis." };
  return { ok: true as const, user };
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  const h = cors(req.headers.get("origin") ?? "");
  if (!h) return new Response("Origine non autorisée.", { status: 403 });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "GET") return reply(405, { ok: false, error: "Méthode non autorisée." }, h);

  try {
    const auth = await requireAdmin(req);
    if (!auth.ok) return reply(auth.status, { ok: false, error: auth.error }, h);

    const url = new URL(req.url);
    const category = url.searchParams.get("category");
    const status = url.searchParams.get("status");
    const allowedCategories = ["cafop","infas","concours_directs","concours_professionnels","ls_psychopeda"];
    const allowedStatuses = ["collected","to_verify","pending_validation","validated","rejected","published","expired"];
    if (category && !allowedCategories.includes(category)) return reply(400,{ok:false,error:"Catégorie invalide."},h);
    if (status && !allowedStatuses.includes(status)) return reply(400,{ok:false,error:"Statut invalide."},h);

    const params = new URLSearchParams();
    params.set("select", "id,source_id,category,title,summary,content,source_url,source_published_at,collected_at,verified_at,expires_at,status,confidence,created_by,created_at,updated_at,info_sources(name,url,trust_level),info_reviews(id,reviewer_id,decision,previous_status,new_status,comment,created_at)");
    params.set("order", "collected_at.desc");
    params.set("limit", "100");
    if (category) params.set("category", `eq.${category}`);
    if (status) params.set("status", `eq.${status}`);

    const r = await db(`info_articles?${params.toString()}`);
    if (!r.ok) throw new Error("INFO_ARTICLES_READ_FAILED");
    const articles = await r.json();
    return reply(200, { ok: true, articles }, h);
  } catch (e) {
    console.error("admin-list-info-articles", e instanceof Error ? e.message : "UNKNOWN");
    return reply(503, { ok: false, error: "Consultation des informations indisponible." }, h);
  }
});
