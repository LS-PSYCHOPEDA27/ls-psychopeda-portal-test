import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';

export async function handler(event) {
  const headers = cors(event, 'GET, OPTIONS');
  if (!headers) return json(403, { ok: false, error: 'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'GET') return json(405, { ok: false, error: 'Méthode non autorisée.' }, headers);
  const auth = String(event.headers?.authorization || event.headers?.Authorization || '');
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return json(401, { ok: false, error: 'Session administrateur requise.' }, headers);
  try {
    const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!base || !key) throw new Error('SERVER_CONFIG_MISSING');
    const who = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${match[1]}` } });
    if (!who.ok) return json(401, { ok: false, error: 'Session invalide.' }, headers);
    const user = await who.json();
    if (!user?.id) return json(401, { ok: false, error: 'Utilisateur non authentifié.' }, headers);
    const p = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);
    if (!p.ok || (await p.json())[0]?.role !== 'admin') return json(403, { ok: false, error: 'Droits administrateur requis.' }, headers);

    const result = await supabaseRequest('payments?status=eq.pending&select=id,user_id,amount,method,reference,status,payment_type,service_code,service_label,service_request_id,inscription_id,diagnostic_request_id,proof_path,submitted_at,created_at&order=submitted_at.asc&limit=100');
    if (!result.ok) throw new Error('PAYMENT_LIST_FAILED');
    const payments = await result.json();
    const userIds = [...new Set(payments.map(row => row.user_id).filter(Boolean))];
    let profiles = [];
    if (userIds.length) {
      const ids = userIds.map(id => `"${id}"`).join(',');
      const profileResult = await supabaseRequest(`profiles?id=in.(${encodeURIComponent(ids)})&select=id,display_name,phone`);
      if (!profileResult.ok) throw new Error('CANDIDATE_PROFILE_LOOKUP_FAILED');
      profiles = await profileResult.json();
    }
    const profileById = new Map(profiles.map(profile => [profile.id, profile]));
    const inscriptionIds = [...new Set(payments.map(row => row.inscription_id).filter(Boolean))];
    let inscriptions = [];
    if (inscriptionIds.length) {
      const ids = inscriptionIds.map(id => `\"${id}\"`).join(',');
      const inscriptionResult = await supabaseRequest(`inscriptions?id=in.(${encodeURIComponent(ids)})&select=id,formation,status`);
      if (!inscriptionResult.ok) throw new Error('PAYMENT_INSCRIPTION_LOOKUP_FAILED');
      inscriptions = await inscriptionResult.json();
    }
    const inscriptionById = new Map(inscriptions.map(row => [row.id,row]));
    const diagnosticIds=[...new Set(payments.map(row=>row.diagnostic_request_id).filter(Boolean))];
    let diagnostics=[];
    if(diagnosticIds.length){const ids=diagnosticIds.map(id=>`\"${id}\"`).join(',');const diagnosticResult=await supabaseRequest(`diagnostic_requests?id=in.(${encodeURIComponent(ids)})&select=id,reference,full_name,diploma,target_exam,priority,details,request_status,payment_status`);if(!diagnosticResult.ok)throw new Error('PAYMENT_DIAGNOSTIC_LOOKUP_FAILED');diagnostics=await diagnosticResult.json();}
    const diagnosticById=new Map(diagnostics.map(row=>[row.id,row]));
    const labels = { inscription: 'Inscription', tuition: 'Scolarité', scolarite: 'Scolarité', auscultation: 'Auscultation', coffre_fort: 'Coffre-fort', guides_premium: 'Guides Premium' };
    const enriched = payments.map(payment => {
      const profile = profileById.get(payment.user_id) || {};
      return {
        ...payment,
        service_label: payment.service_label || labels[payment.payment_type] || 'Service complémentaire',
        candidate_name: profile.display_name || 'Candidat',
        candidate_phone: profile.phone || '',
        formation: inscriptionById.get(payment.inscription_id)?.formation || null,
        inscription_status: inscriptionById.get(payment.inscription_id)?.status || null,
        diagnostic_request: diagnosticById.get(payment.diagnostic_request_id) || null,
      };
    });
    return json(200, { ok: true, payments: enriched }, headers);
  } catch (error) {
    console.error('admin-list-payments:', error.message);
    return json(503, { ok: false, error: 'Liste des paiements indisponible.' }, headers);
  }
}
