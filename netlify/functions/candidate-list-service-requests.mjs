import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateCandidate } from '../shared/candidate-auth.mjs';
export async function handler(event) {
  const headers = cors(event, 'GET, OPTIONS');
  if (!headers) return json(403, { ok:false, error:'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode:204, headers, body:'' };
  if (event.httpMethod !== 'GET') return json(405, { ok:false, error:'Méthode non autorisée.' }, headers);
  try {
    const auth = await authenticateCandidate(event);
    if (!auth.ok) return json(auth.statusCode, { ok:false, error:auth.error }, headers);
    const requests = await supabaseRequest('candidate_service_requests?email=eq.' + encodeURIComponent(auth.email) + '&service_type=in.(registration,plan_cadenas,moteur_urgence,coffre_fort,premium_guide)&select=id,reference,service_type,expected_amount,request_status,payment_status,details,deliverable_status,deliverable_note,deliverable_document_id,delivered_at,created_at&order=created_at.desc&limit=50');
    if (!requests.ok) throw new Error('SERVICE_REQUEST_LOOKUP_FAILED');
    return json(200, { ok:true, requests:await requests.json() }, headers);
  } catch (error) {
    console.error('candidate-list-service-requests:', error.message);
    return json(503, { ok:false, error:'Demandes de service indisponibles.' }, headers);
  }
}
