import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateAdmin } from '../shared/admin-auth.mjs';

export async function handler(event) {
  const headers = cors(event, 'GET, OPTIONS');
  if (!headers) return json(403, { ok: false, error: 'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'GET') return json(405, { ok: false, error: 'Méthode non autorisée.' }, headers);
  try {
    const auth = await authenticateAdmin(event);
    if (!auth.ok) return json(auth.statusCode, { ok: false, error: auth.error }, headers);
    const result = await supabaseRequest('candidate_service_requests?select=id,reference,service_type,full_name,phone,email,pathway,target_exam,expected_amount,details,request_status,payment_status,lead_source_first,lead_source_last,utm_source,utm_medium,utm_campaign,campaign_code,deliverable_status,deliverable_note,delivered_at,created_at&order=created_at.desc&limit=100');
    if (!result.ok) throw new Error('SERVICE_REQUEST_LIST_FAILED');
    return json(200, { ok: true, requests: await result.json() }, headers);
  } catch (error) {
    console.error('admin-list-service-requests:', error.message);
    return json(503, { ok: false, error: 'Demandes de service indisponibles.' }, headers);
  }
}
