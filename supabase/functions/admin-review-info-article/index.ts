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
  if (req.method !== "POST") return reply(405, { ok: false, error: "Méthode non autorisée." }, h);

  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > 8000) return reply(413,{ok:false,error:"Requête trop volumineuse."},h);
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw || "{}"); } catch { return reply(400,{ok:false,error:"Données invalides."},h); }

  const articleId = String(b.article_id ?? "");
  const decision = String(b.decision ?? "");
  const comment = String(b.comment ?? "").trim();
  if (!UUID.test(articleId)) return reply(400,{ok:false,error:"Identifiant d’article invalide."},h);
  if (!["verified","correction_requested","validated","rejected"].includes(decision)) return reply(400,{ok:false,error:"Décision invalide."},h);
  if (decision === "rejected" && comment.length < 5) return reply(400,{ok:false,error:"Un motif de rejet d’au moins 5 caractères est obligatoire."},h);
  if (comment.length > 4000) return reply(400,{ok:false,error:"Commentaire trop long."},h);

  try {
    const auth = await requireAdmin(req);
    if (!auth.ok) return reply(auth.status,{ok:false,error:auth.error},h);
    const r = await db("rpc/admin_review_info_article", {
      method: "POST",
      body: JSON.stringify({
        p_article_id: articleId,
        p_admin_id: auth.user.id,
        p_decision: decision,
        p_comment: comment || null
      })
    });
    if (!r.ok) {
      const detail = await r.text();
      if (detail.includes("article_not_found")) return reply(404,{ok:false,error:"Information introuvable."},h);
      if (detail.includes("admin_required")) return reply(403,{ok:false,error:"Droits administrateur requis."},h);
      if (detail.includes("rejection_reason_required")) return reply(400,{ok:false,error:"Motif de rejet obligatoire."},h);
      if (detail.includes("invalid_transition") || detail.includes("article_must_be_pending_validation") || detail.includes("article_not_reviewable")) return reply(409,{ok:false,error:"Cette décision n’est pas autorisée pour l’état actuel de l’information."},h);
      throw new Error("INFO_REVIEW_FAILED");
    }
    return reply(200,{ok:true,review_id:await r.json(),message:"Décision enregistrée dans l’historique."},h);
  } catch (e) {
    console.error("admin-review-info-article", e instanceof Error ? e.message : "UNKNOWN");
    return reply(503,{ok:false,error:"Enregistrement de la décision indisponible."},h);
  }
});
