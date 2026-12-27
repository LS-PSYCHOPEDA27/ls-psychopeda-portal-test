import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "POST requis." }), {
      status: 405, headers: corsHeaders,
    });
  }

  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL");
  const to = "lspsychopeda.contact@gmail.com";

  if (!apiKey || !from) {
    return new Response(JSON.stringify({
      ok: false,
      error: "Secret Resend manquant.",
      hasApiKey: Boolean(apiKey),
      hasFromEmail: Boolean(from),
    }), { status: 500, headers: corsHeaders });
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: "Test technique LS-PSYCHOPEDA",
        text: "Ceci est un unique e-mail de test technique de LS-PSYCHOPEDA (environnement TEST). Aucun compte candidat ni aucune notification en attente n'ont été traités.",
      }),
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return new Response(JSON.stringify({
        ok: false,
        status: response.status,
        error: result?.message ?? "Resend a refusé la demande.",
      }), { status: 502, headers: corsHeaders });
    }

    return new Response(JSON.stringify({
      ok: true,
      message: "Demande d'envoi acceptée par Resend.",
      recipient: to,
      emailId: result?.id ?? null,
    }), { status: 200, headers: corsHeaders });
  } catch (_error) {
    return new Response(JSON.stringify({
      ok: false,
      error: "Échec de connexion au service d'envoi.",
    }), { status: 502, headers: corsHeaders });
  }
});