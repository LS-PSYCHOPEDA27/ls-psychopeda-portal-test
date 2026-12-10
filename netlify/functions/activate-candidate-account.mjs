import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { UUID_PATTERN } from '../shared/manual-payment-contract.mjs';

export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS');
  if (!headers) return json(403, { ok: false, error: 'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Méthode non autorisée.' }, headers);
  const token = String(event.headers?.authorization || event.headers?.Authorization || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return json(401, { ok: false, error: 'Session e-mail vérifiée requise.' }, headers);
  try {
    const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!base || !key) throw new Error('SERVER_CONFIG_MISSING');
    const who = await fetch(base + '/auth/v1/user', { headers: { apikey: key, Authorization: 'Bearer ' + token } });
    if (!who.ok) return json(401, { ok: false, error: 'Session invalide.' }, headers);
    const user = await who.json();
    if (!user?.id || !UUID_PATTERN.test(user.id) || !user.email || !user.email_confirmed_at) return json(403, { ok: false, error: 'Vérifiez d’abord le code reçu par e-mail.' }, headers);
    const email = String(user.email).trim().toLowerCase();
    const existingRes = await supabaseRequest('profiles?id=eq.' + encodeURIComponent(user.id) + '&select=id,role,display_name,email&limit=1');
    if (!existingRes.ok) throw new Error('PROFILE_LOOKUP_FAILED');
    const existing = (await existingRes.json())[0];
    if (existing && existing.role !== 'candidate') return json(403, { ok: false, error: 'Ce compte n’est pas un compte candidat.' }, headers);
    if (existing?.email && existing.email.toLowerCase() !== email) return json(403, { ok: false, error: 'Adresse e-mail du profil différente du compte authentifié.' }, headers);
    const requestRes = await supabaseRequest('candidate_service_requests?service_type=eq.registration&email=eq.' + encodeURIComponent(email) + '&request_status=in.(received,in_review,completed)&select=id,full_name,email,pathway,target_exam,created_at&order=created_at.desc&limit=1');
    if (!requestRes.ok) throw new Error('PREREGISTRATION_LOOKUP_FAILED');
    const preregistration = (await requestRes.json())[0];
    if (!preregistration) return json(403, { ok: false, error: 'Aucune demande d’inscription préalable ne correspond à cette adresse e-mail. Contactez la Direction.' }, headers);
    if (!existing) {
      const inserted = await supabaseRequest('profiles', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ id: user.id, role: 'candidate', display_name: preregistration.full_name, email, access_mode: 'active' }) });
      if (!inserted.ok) { console.error('activate-candidate-account profile:', await inserted.text()); throw new Error('PROFILE_CREATE_FAILED'); }
    } else {
      const patched = await supabaseRequest('profiles?id=eq.' + encodeURIComponent(user.id), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ email, display_name: existing.display_name || preregistration.full_name }) });
      if (!patched.ok) throw new Error('PROFILE_EMAIL_SYNC_FAILED');
    }
    const formation = String(preregistration.target_exam || preregistration.pathway || 'Formation à confirmer').trim().slice(0, 160);
    const inscriptionRes = await supabaseRequest('inscriptions?user_id=eq.' + encodeURIComponent(user.id) + '&formation=eq.' + encodeURIComponent(formation) + '&select=id,status&limit=1');
    if (!inscriptionRes.ok) throw new Error('INSCRIPTION_LOOKUP_FAILED');
    let inscription = (await inscriptionRes.json())[0];
    if (!inscription) {
      const created = await supabaseRequest('inscriptions', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ user_id: user.id, formation, status: 'pending' }) });
      if (!created.ok) { console.error('activate-candidate-account inscription:', await created.text()); throw new Error('INSCRIPTION_CREATE_FAILED'); }
      inscription = (await created.json())[0];
    }
    const metadata = { ...(user.app_metadata || {}), role: 'candidate' };
    const roleUpdate = await fetch(base + '/auth/v1/admin/users/' + encodeURIComponent(user.id), { method: 'PUT', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ app_metadata: metadata }) });
    if (!roleUpdate.ok) { console.error('activate-candidate-account app_metadata:', await roleUpdate.text()); throw new Error('AUTH_ROLE_UPDATE_FAILED'); }
    return json(200, { ok: true, profile_created: !existing, inscription_status: inscription?.status || 'pending', message: 'Compte candidat activé. Votre inscription reste en attente de validation par la Direction ; les cours ne sont pas encore débloqués.' }, headers);
  } catch (error) {
    console.error('activate-candidate-account:', error.message);
    return json(503, { ok: false, error: 'Activation du compte impossible pour le moment. Contactez la Direction.' }, headers);
  }
}
