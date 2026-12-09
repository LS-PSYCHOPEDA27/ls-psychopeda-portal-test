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
    const result = await supabaseRequest('inscriptions?select=id,user_id,formation,status,approved_by,approved_at,admin_note,tuition_due,registration_fee,created_at,updated_at&order=created_at.desc&limit=100');
    if (!result.ok) throw new Error('INSCRIPTION_LIST_FAILED');
    const inscriptions = await result.json();
    const ids = [...new Set(inscriptions.map(row => row.user_id).filter(Boolean))];
    let profiles = [];
    if (ids.length) {
      const inList = ids.map(id => `"${id}"`).join(',');
      const p = await supabaseRequest(`profiles?id=in.(${encodeURIComponent(inList)})&select=id,display_name,phone`);
      if (!p.ok) throw new Error('INSCRIPTION_PROFILE_LOOKUP_FAILED');
      profiles = await p.json();
    }
    const byId = new Map(profiles.map(row => [row.id,row]));
    return json(200,{ok:true,inscriptions:inscriptions.map(row=>({...row,candidate_name:byId.get(row.user_id)?.display_name||'Candidat',candidate_phone:byId.get(row.user_id)?.phone||''}))},headers);
  } catch (error) {
    console.error('admin-list-inscriptions:',error.message);
    return json(503,{ok:false,error:'Liste des inscriptions indisponible.'},headers);
  }
}
