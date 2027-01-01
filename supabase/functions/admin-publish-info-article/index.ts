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
  return fetch(`${BASE.replace(/\/$/, "")}/rest/v1/${path}`, { ...init, headers });
}
async function requireAdmin(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { ok: false as const, status: 401, error: "Session administrateur requise." };
  if (!PUBLIC || !BASE.startsWith("https://")) throw new Error("AUTH_CONFIG_MISSING");
  const who = await fetch(`${BASE.replace(/\/$/, "")}/auth/v1/user`, {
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
  if (req.method !== "POST") return reply(405, { ok: false, error: "Méthode non autorisée." }, h);

  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > 8000) return reply(413,{ok:false,error:"Requête trop volumineuse."},h);
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw || "{}"); } catch { return reply(400,{ok:false,error:"Données invalides."},h); }

  const articleId = String(b.article_id ?? "");
  const audience = String(b.audience ?? "all");
  const publishAt = b.publish_at == null ? new Date().toISOString() : String(b.publish_at);
  const expiresAt = b.expires_at == null || b.expires_at === "" ? null : String(b.expires_at);
  if (!UUID.test(articleId)) return reply(400,{ok:false,error:"Identifiant d’article invalide."},h);
  if (!["all","candidates"].includes(audience)) return reply(400,{ok:false,error:"Public cible invalide."},h);
  if (Number.isNaN(Date.parse(publishAt)) || (expiresAt !== null && (Number.isNaN(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.parse(publishAt)))) {
    return reply(400,{ok:false,error:"Dates de publication invalides."},h);
  }

  try {
    const auth = await requireAdmin(req);
    if (!auth.ok) return reply(auth.status,{ok:false,error:auth.error},h);
    const r = await db("rpc/admin_publish_info_article", {
      method: "POST",
      body: JSON.stringify({
        p_article_id: articleId,
        p_admin_id: auth.user.id,
        p_audience: audience,
        p_publish_at: publishAt,
        p_expires_at: expiresAt
      })
    });
    if (!r.ok) {
      const detail = await r.text();
      if (detail.includes("article_not_found")) return reply(404,{ok:false,error:"Information introuvable."},h);
      if (detail.includes("admin_required")) return reply(403,{ok:false,error:"Droits administrateur requis."},h);
      if (detail.includes("human_validation_required") || detail.includes("latest_review_not_validated")) return reply(409,{ok:false,error:"Publication refusée : une validation administrative préalable est obligatoire."},h);
      if (detail.includes("article_already_published")) return reply(409,{ok:false,error:"Cette information possède déjà une publication."},h);
      if (detail.includes("source_reference_required") || detail.includes("source_not_verified") || detail.includes("article_content_required") || detail.includes("invalid_publication_dates")) return reply(400,{ok:false,error:"La source doit être enregistrée, active et vérifiée ; le contenu et les dates doivent aussi être conformes."},h);
      throw new Error("INFO_PUBLICATION_FAILED");
    }
    return reply(200,{ok:true,announcement_id:await r.json(),message:"Publication créée après validation administrative."},h);
  } catch (e) {
    console.error("admin-publish-info-article", e instanceof Error ? e.message : "UNKNOWN");
    return reply(503,{ok:false,error:"Publication indisponible."},h);
  }
});
