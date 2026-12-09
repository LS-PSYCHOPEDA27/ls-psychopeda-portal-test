import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateAdmin } from '../shared/admin-auth.mjs';
import { UUID_PATTERN } from '../shared/manual-payment-contract.mjs';

export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS');
  if (!headers) return json(403, { ok: false, error: 'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Méthode non autorisée.' }, headers);
  if (Buffer.byteLength(event.body || '', 'utf8') > 3000) return json(413, { ok: false, error: 'Requête trop volumineuse.' }, headers);
  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch { return json(400, { ok: false, error: 'Données invalides.' }, headers); }
  const requestId = String(body.request_id || '');
  const status = String(body.request_status || '');
  if (!UUID_PATTERN.test(requestId) || !['in_review','completed','cancelled'].includes(status)) {
    return json(400, { ok: false, error: 'Identifiant ou statut invalide.' }, headers);
  }
  try {
    const auth = await authenticateAdmin(event);
    if (!auth.ok) return json(auth.statusCode, { ok: false, error: auth.error }, headers);
    const completing = status === 'completed';
    const deliverableNote = String(body.deliverable_note || '').trim().slice(0, 5000);
    const documentId = null;
    if (completing && deliverableNote.length < 5) {
      return json(400, { ok:false, error:'Décrivez le livrable effectivement remis au candidat (minimum 5 caractères).' }, headers);
    }
    const rpcName = completing ? 'rpc/admin_complete_service_request_with_deliverable' : 'rpc/admin_update_candidate_service_request';
    const rpcArgs = completing
      ? { p_request_id:requestId, p_deliverable_note:deliverableNote, p_document_id:documentId, p_admin_id:auth.user.id }
      : { p_request_id:requestId, p_request_status:status, p_admin_id:auth.user.id };
    const result = await supabaseRequest(rpcName, { method:'POST', body:JSON.stringify(rpcArgs) });
    if (!result.ok) {
      const detail = await result.text();
      if (detail.includes('service_request_not_found')) return json(404, { ok:false, error:'Demande introuvable.' }, headers);
      if (detail.includes('service_request_already_closed')) return json(409, { ok:false, error:'Cette demande est déjà clôturée.' }, headers);
      if (detail.includes('deliverable_required')) return json(400, { ok:false, error:'Un livrable doit être enregistré avant la clôture.' }, headers);
      if (detail.includes('service_payment_or_free_slot_required')) return json(409, { ok:false, error:'Paiement confirmé ou place gratuite Moteur d’urgence attribuée requis avant la clôture.' }, headers);
      throw new Error('SERVICE_REQUEST_UPDATE_FAILED');
    }
    return json(200, { ok:true, request_id:requestId, request_status:status, deliverable_status:completing?'delivered':undefined }, headers);
  } catch (error) {
    console.error('admin-update-service-request:', error.message);
    return json(503, { ok: false, error: 'Mise à jour de la demande indisponible.' }, headers);
  }
}
