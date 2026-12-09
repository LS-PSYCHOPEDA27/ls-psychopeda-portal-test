import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';

const serverKey = () => process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS');
  if (!headers) return json(403, { ok: false, error: 'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Méthode non autorisée.' }, headers);
  if (Buffer.byteLength(event.body || '', 'utf8') > 4000) return json(413, { ok: false, error: 'Requête trop volumineuse.' }, headers);

  const auth = String(event.headers?.authorization || event.headers?.Authorization || '');
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return json(401, { ok: false, error: 'Session administrateur requise.' }, headers);

  let data;
  try { data = JSON.parse(event.body || '{}'); }
  catch { return json(400, { ok: false, error: 'Données invalides.' }, headers); }
  const paymentId = String(data.payment_id || '');
  const decision = String(data.decision || '');
  const reason = typeof data.reason === 'string' ? data.reason.trim().slice(0, 500) : null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(paymentId) || !['confirmed', 'rejected'].includes(decision)) {
    return json(400, { ok: false, error: 'Identifiant ou décision invalide.' }, headers);
  }
  if (decision === 'rejected' && !reason) {
    return json(400, { ok: false, error: 'Un motif est obligatoire pour rejeter un paiement.' }, headers);
  }

  try {
    const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
    const key = serverKey();
    if (!base || !key) throw new Error('SUPABASE_SERVER_CONFIG_MISSING');
    // Validate the caller's JWT with Supabase Auth; never trust a client-supplied admin id.
    const who = await fetch(`${base}/auth/v1/user`, {
      headers: { apikey: key, Authorization: `Bearer ${match[1]}` }
    });
    if (!who.ok) return json(401, { ok: false, error: 'Session invalide ou expirée.' }, headers);
    const user = await who.json();
    if (!user?.id) return json(401, { ok: false, error: 'Utilisateur non authentifié.' }, headers);

    const profile = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);
    if (!profile.ok) throw new Error('ADMIN_ROLE_LOOKUP_FAILED');
    const rows = await profile.json();
    if (rows[0]?.role !== 'admin') return json(403, { ok: false, error: 'Droits administrateur requis.' }, headers);

    const result = await supabaseRequest('rpc/admin_verify_payment', {
      method: 'POST',
      body: JSON.stringify({ p_payment_id: paymentId, p_decision: decision, p_reason: reason, p_admin_id: user.id })
    });
    if (!result.ok) {
      const detail = await result.text();
      if (detail.includes('payment_already_decided')) return json(409, { ok: false, error: 'Ce paiement a déjà été décidé.' }, headers);
      if (detail.includes('payment_not_found')) return json(404, { ok: false, error: 'Paiement introuvable.' }, headers);
      throw new Error('ADMIN_PAYMENT_UPDATE_FAILED');
    }
    return json(200, { ok: true, payment_id: paymentId, status: decision, message: decision === 'confirmed' ? 'Paiement validé. Les droits seront recalculés selon le montant confirmé.' : 'Paiement rejeté. Aucun accès n’est accordé.' }, headers);
  } catch (error) {
    console.error('admin-verify-payment:', error.message);
    return json(503, { ok: false, error: 'Validation administrative momentanément indisponible.' }, headers);
  }
}
