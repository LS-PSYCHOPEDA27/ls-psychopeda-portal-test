import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const ORIGINS = new Set([
  "https://ls-psychopeda27.github.io",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseKey(raw: string | undefined): string {
  if (!raw) return "";
  try {
    const value = JSON.parse(raw);
    const key = value.default ?? Object.values(value)[0];
    return typeof key === "string" ? key : "";
  } catch {
    return "";
  }
}

function serverKey(): string {
  const key = parseKey(Deno.env.get("SUPABASE_SECRET_KEYS"))
    || Deno.env.get("SUPABASE_SECRET_KEY")
    || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
    || "";
  if (!key) throw new Error("SERVER_KEY_UNAVAILABLE");
  return key;
}

function publicKey(): string {
  const key = parseKey(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"))
    || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")
    || Deno.env.get("SUPABASE_ANON_KEY")
    || "";
  if (!key) throw new Error("PUBLIC_KEY_UNAVAILABLE");
  return key;
}

const SERVICE = serverKey();
const PUBLIC = publicKey();

function cors(origin: string) {
  if (!ORIGINS.has(origin)) return null;
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
    "Vary": "Origin",
  };
}

function reply(status: number, body: Record<string, unknown>, headers: HeadersInit) {
  return new Response(JSON.stringify(body), { status, headers });
}

async function db(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("apikey", SERVICE);
  headers.set("Content-Type", "application/json");
  if (!SERVICE.startsWith("sb_secret_")) headers.set("Authorization", `Bearer ${SERVICE}`);
  return fetch(`${BASE}/rest/v1/${path}`, { ...init, headers });
}

async function authenticatedUser(token: string) {
  const response = await fetch(`${BASE}/auth/v1/user`, {
    headers: { apikey: PUBLIC, Authorization: `Bearer ${token}` },
  });
  return response.ok ? await response.json() : null;
}

async function findExisting(serviceRequestId: string) {
  const response = await db(
    `inscriptions?service_request_id=eq.${encodeURIComponent(serviceRequestId)}&select=id,user_id,formation,status,registration_fee,service_request_id&limit=1`,
  );
  if (!response.ok) throw new Error("EXISTING_INSCRIPTION_LOOKUP_FAILED");
  return (await response.json())[0] ?? null;
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin") ?? "";
  const headers = cors(origin);
  if (!headers) return new Response("Origine non autorisée.", { status: 403 });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") {
    return reply(405, { ok: false, error: "Méthode non autorisée." }, headers);
  }

  try {
    if (!BASE.startsWith("https://") || !SERVICE || !PUBLIC) {
      throw new Error("SERVER_CONFIGURATION_UNAVAILABLE");
    }

    const token = request.headers.get("authorization")?.match(/^Bearer\\s+(.+)$/i)?.[1];
    if (!token) return reply(401, { ok: false, error: "Session candidat requise." }, headers);

    const user = await authenticatedUser(token);
    if (!user?.id || !UUID.test(user.id) || !user.email_confirmed_at || typeof user.email !== "string") {
      return reply(403, { ok: false, error: "Vérifiez votre adresse e-mail avant de créer votre dossier." }, headers);
    }

    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 2048) {
      return reply(413, { ok: false, error: "Requête trop volumineuse." }, headers);
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw || "{}");
    } catch {
      return reply(400, { ok: false, error: "Données invalides." }, headers);
    }

    const serviceRequestId = String(body.service_request_id ?? "");
    if (!UUID.test(serviceRequestId)) {
      return reply(400, { ok: false, error: "Référence de demande invalide." }, headers);
    }

    const email = user.email.trim().toLowerCase();
    const profileResponse = await db(
      `profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,role&limit=1`,
    );
    if (!profileResponse.ok) throw new Error("PROFILE_LOOKUP_FAILED");
    const profile = (await profileResponse.json())[0];
    if (!profile || profile.role !== "candidate") {
      return reply(403, { ok: false, error: "Un compte candidat est requis." }, headers);
    }
    if (profile.email && String(profile.email).trim().toLowerCase() !== email) {
      return reply(403, { ok: false, error: "L’adresse e-mail du profil ne correspond pas au compte connecté." }, headers);
    }

    const requestResponse = await db(
      `candidate_service_requests?id=eq.${encodeURIComponent(serviceRequestId)}&email=eq.${encodeURIComponent(email)}&select=id,reference,service_type,full_name,email,target_exam,pathway,expected_amount,request_status,lead_source_first,lead_source_last,utm_source,utm_medium,utm_campaign,campaign_code&limit=1`,
    );
    if (!requestResponse.ok) throw new Error("SERVICE_REQUEST_LOOKUP_FAILED");
    const serviceRequest = (await requestResponse.json())[0];
    if (!serviceRequest) {
      return reply(404, { ok: false, error: "Aucune demande d’inscription correspondante à ce compte e-mail." }, headers);
    }
    if (serviceRequest.service_type !== "registration") {
      return reply(400, { ok: false, error: "Cette demande ne concerne pas une inscription à une formation." }, headers);
    }
    if (serviceRequest.request_status === "cancelled") {
      return reply(409, { ok: false, error: "Cette demande a été annulée. Contactez la Direction." }, headers);
    }
    if (Number(serviceRequest.expected_amount) !== 2000) {
      return reply(409, { ok: false, error: "Le montant des frais d’inscription doit être vérifié par la Direction." }, headers);
    }

    const existing = await findExisting(serviceRequestId);
    if (existing) {
      if (existing.user_id !== user.id) {
        return reply(409, { ok: false, error: "Cette demande est déjà rattachée à un autre compte." }, headers);
      }
      return reply(200, {
        ok: true,
        already_exists: true,
        inscription: {
          id: existing.id,
          formation: existing.formation,
          status: existing.status,
          registration_fee: existing.registration_fee,
          service_request_id: existing.service_request_id,
        },
        message: "Votre dossier d’inscription est déjà créé. Son statut reste soumis à la validation de la Direction.",
      }, headers);
    }

    const formation = String(serviceRequest.target_exam || serviceRequest.pathway || "").trim().slice(0, 160);
    if (formation.length < 2) {
      return reply(409, { ok: false, error: "Le concours visé doit être précisé avant la création du dossier." }, headers);
    }

    const payload = {
      user_id: user.id,
      formation,
      status: "pending",
      registration_fee: 2000,
      tuition_due: null,
      service_request_id: serviceRequest.id,
      lead_source_first: serviceRequest.lead_source_first ?? null,
      lead_source_last: serviceRequest.lead_source_last ?? null,
      utm_source: serviceRequest.utm_source ?? null,
      utm_medium: serviceRequest.utm_medium ?? null,
      utm_campaign: serviceRequest.utm_campaign ?? null,
      campaign_code: serviceRequest.campaign_code ?? null,
    };

    const inserted = await db("inscriptions", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(payload),
    });

    if (!inserted.ok) {
      if (inserted.status === 409) {
        const raced = await findExisting(serviceRequestId);
        if (raced) {
          if (raced.user_id !== user.id) {
            return reply(409, { ok: false, error: "Cette demande est déjà rattachée à un autre compte." }, headers);
          }
          return reply(200, {
            ok: true,
            already_exists: true,
            inscription: {
              id: raced.id,
              formation: raced.formation,
              status: raced.status,
              registration_fee: raced.registration_fee,
              service_request_id: raced.service_request_id,
            },
          }, headers);
        }
      }
      console.error("candidate-create-inscription", "INSCRIPTION_INSERT_FAILED", inserted.status);
      return reply(503, { ok: false, error: "Création du dossier indisponible. Réessayez plus tard." }, headers);
    }

    const inscription = (await inserted.json())[0];
    if (!inscription?.id) throw new Error("INSCRIPTION_ID_MISSING");

    return reply(201, {
      ok: true,
      already_exists: false,
      inscription: {
        id: inscription.id,
        formation: inscription.formation,
        status: inscription.status,
        registration_fee: inscription.registration_fee,
        service_request_id: inscription.service_request_id,
      },
      message: "Votre dossier d’inscription est créé en attente. Les frais d’inscription et la scolarité restent soumis à la vérification et à la validation administrative.",
    }, headers);
  } catch (error) {
    console.error("candidate-create-inscription", error instanceof Error ? error.message : "UNKNOWN");
    return reply(503, { ok: false, error: "Création du dossier indisponible pour le moment." }, headers);
  }
});
