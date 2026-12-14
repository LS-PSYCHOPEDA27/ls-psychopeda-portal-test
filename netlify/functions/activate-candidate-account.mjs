import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { UUID_PATTERN } from '../shared/manual-payment-contract.mjs';

export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS');
  if (!headers) return json(403, { ok: false, error: 'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Méthode non autorisée.' }, headers);
  const token = String(event.headers?.authorization || event.headers?.Authorization || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return json(401, { ok: false, error: 'Session vérifiée requise.' }, headers);

  try {
    const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!base || !key) throw new Error('SERVER_CONFIG_MISSING');
    const who = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
    if (!who.ok) return json(401, { ok: false, error: 'Session invalide.' }, headers);
    const user = await who.json();
    if (!user?.id || !UUID_PATTERN.test(user.id) || !user.email_confirmed_at || typeof user.email !== 'string') {
      return json(403, { ok: false, error: 'Vérifiez d’abord votre adresse e-mail.' }, headers);
    }
    const email = user.email.trim().toLowerCase();

    const existingProfileRes = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,role,display_name,email,concours&limit=1`);
    if (!existingProfileRes.ok) throw new Error('PROFILE_LOOKUP_FAILED');
    const existingProfile = (await existingProfileRes.json())[0];
    if (existingProfile && existingProfile.role !== 'candidate') return json(403, { ok: false, error: 'Ce compte n’est pas un compte candidat.' }, headers);
    

    const requestRes = await supabaseRequest(`candidate_service_requests?service_type=eq.registration&email=eq.${encodeURIComponent(email)}&request_status=in.(received,in_review,completed)&select=id,full_name,email,phone,pathway,target_exam,created_at&order=created_at.desc&limit=1`);
    if (!requestRes.ok) throw new Error('PREREGISTRATION_LOOKUP_FAILED');
    const preregistration = (await requestRes.json())[0];
    if (!preregistration) return json(403, { ok: false, error: 'Aucune demande d’inscription préalable ne correspond à cette adresse e-mail. Contactez la Direction.' }, headers);

    if (!existingProfile) {
      const profileInsert = await supabaseRequest('profiles', {
        method: 'POST', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ id: user.id, email, role: 'candidate', display_name: preregistration.full_name, concours: preregistration.target_exam || preregistration.pathway || null, phone: preregistration.phone || null, access_mode: 'active' })
      });
      if (!profileInsert.ok) { console.error('activate-candidate-account profile:', await profileInsert.text()); throw new Error('PROFILE_CREATE_FAILED'); }
    } else {
      const profilePatch = {};
      if (!existingProfile.email) profilePatch.email = email;
      if (!existingProfile.concours) profilePatch.concours = preregistration.target_exam || preregistration.pathway || null;
      if (!existingProfile.display_name) profilePatch.display_name = preregistration.full_name;
      if (Object.keys(profilePatch).length) {
        const updated = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(user.id)}`, {
          method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(profilePatch)
        });
        if (!updated.ok) throw new Error('PROFILE_UPDATE_FAILED');
      }
    }

    const formation = String(preregistration.target_exam || preregistration.pathway || 'Formation à confirmer').trim().slice(0,160);
    const inscriptionRes = await supabaseRequest(`inscriptions?user_id=eq.${encodeURIComponent(user.id)}&formation=eq.${encodeURIComponent(formation)}&select=id,status&limit=1`);
    if (!inscriptionRes.ok) throw new Error('INSCRIPTION_LOOKUP_FAILED');
    let inscription = (await inscriptionRes.json())[0];
    if (!inscription) {
      const inserted = await supabaseRequest('inscriptions', {
        method: 'POST', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ user_id: user.id, formation, status: 'pending' })
      });
      if (!inserted.ok) { console.error('activate-candidate-account inscription:', await inserted.text()); throw new Error('INSCRIPTION_CREATE_FAILED'); }
      inscription = (await inserted.json())[0];
    }

    const appMetadata={...(user.app_metadata||{}),role:'candidate'};
    const roleUpdate=await fetch(`${base}/auth/v1/admin/users/${encodeURIComponent(user.id)}`,{method:'PUT',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({app_metadata:appMetadata})});
    if(!roleUpdate.ok){console.error('activate-candidate-account app_metadata:',await roleUpdate.text());throw new Error('AUTH_ROLE_UPDATE_FAILED');}

    return json(200, {
      ok: true,
      profile_created: !existingProfile,
      inscription_status: inscription?.status || 'pending',
      message: 'Compte candidat activé. Votre inscription reste en attente de validation par la Direction ; les cours ne sont pas encore débloqués.'
    }, headers);
  } catch (error) {
    console.error('activate-candidate-account:', error.message);
    return json(503, { ok: false, error: 'Activation du compte impossible pour le moment. Contactez la Direction.' }, headers);
  }
}
