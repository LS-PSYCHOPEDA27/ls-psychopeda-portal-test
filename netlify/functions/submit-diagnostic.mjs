import { randomBytes } from 'node:crypto';
import { json, cors, supabaseRequest, normalizeCiPhone } from '../shared/payment-core.mjs';
import { rateLimit } from '../shared/payment-guards.mjs';
import { UUID_PATTERN } from '../shared/manual-payment-contract.mjs';

const clean = (value, max) => String(value ?? '').trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
const makeReference = () => `LSA-${randomBytes(5).toString('hex').toUpperCase()}`;

export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS');
  if (!headers) return json(403, { ok: false, error: 'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Méthode non autorisée.' }, headers);
  if (Buffer.byteLength(event.body || '', 'utf8') > 8000) return json(413, { ok: false, error: 'Formulaire trop volumineux.' }, headers);

  const auth = String(event.headers?.authorization || event.headers?.Authorization || '');
  const token = auth.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return json(401, { ok: false, error: 'Connectez-vous à votre compte candidat.' }, headers);

  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch { return json(400, { ok: false, error: 'Données invalides.' }, headers); }
  if (clean(body.website, 200)) return json(202, { ok: true, message: 'Demande reçue.' }, headers);

  const fullName = clean(body.full_name, 120);
  const diploma = clean(body.diploma, 120);
  const targetExam = clean(body.target_exam, 160);
  const priority = clean(body.priority, 160);
  const details = clean(body.details, 1500);
  if (fullName.length < 2 || diploma.length < 2 || targetExam.length < 2 || priority.length < 2) {
    return json(400, { ok: false, error: 'Veuillez renseigner le nom, le diplôme, le concours et le besoin prioritaire.' }, headers);
  }

  try {
    const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!base || !key) throw new Error('SERVER_CONFIG_MISSING');
    const who = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
    if (!who.ok) return json(401, { ok: false, error: 'Session invalide ou expirée.' }, headers);
    const user = await who.json();
    if (!user?.id || !UUID_PATTERN.test(user.id)) return json(401, { ok: false, error: 'Utilisateur non authentifié.' }, headers);
    if (!user.phone_confirmed_at) return json(403, { ok: false, error: 'Vérifiez votre numéro par SMS avant de demander une Auscultation.' }, headers);

    const profileRes = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,phone,role&limit=1`);
    if (!profileRes.ok) throw new Error('PROFILE_LOOKUP_FAILED');
    const profile = (await profileRes.json())[0];
    if (!profile || profile.role !== 'candidate') return json(403, { ok: false, error: 'Compte candidat requis.' }, headers);
    let profilePhone;
    let formPhone;
    let authPhone;
    try { profilePhone = normalizeCiPhone(profile.phone); formPhone = normalizeCiPhone(body.phone); authPhone=normalizeCiPhone(user.phone); }
    catch { return json(409, { ok: false, error: 'Le numéro de téléphone du compte doit être vérifié par la Direction.' }, headers); }
    if (profilePhone !== authPhone || formPhone !== authPhone) return json(403, { ok: false, error: 'Le téléphone du formulaire et du profil doit correspondre au numéro vérifié du compte candidat.' }, headers);

    const limit = await rateLimit('diagnostic', `diagnostic:${user.id}`, 3, 86400);
    if (!limit.allowed) return json(429, { ok: false, error: 'Une demande récente existe déjà pour ce compte. Contactez la Direction si nécessaire.' }, { ...headers, 'Retry-After': String(limit.retryAfter) });

    const reference = makeReference();
    const row = {
      user_id: user.id, reference, full_name: fullName, diploma, phone: profilePhone,
      target_exam: targetExam, priority, details, service_amount: 1000,
      payment_status: 'pending', request_status: 'received',
      lead_source_first: ['FACEBOOK','YOUTUBE','WHATSAPP','SMS','EMAIL','SITE_WEB','PARRAINAGE','AUTRE'].includes(clean(body.lead_source,30).toUpperCase()) ? clean(body.lead_source,30).toUpperCase() : 'SITE_WEB',
      lead_source_last: ['FACEBOOK','YOUTUBE','WHATSAPP','SMS','EMAIL','SITE_WEB','PARRAINAGE','AUTRE'].includes(clean(body.lead_source,30).toUpperCase()) ? clean(body.lead_source,30).toUpperCase() : 'SITE_WEB',
      utm_source: clean(body.utm_source,120) || null, utm_medium: clean(body.utm_medium,120) || null,
      utm_campaign: clean(body.utm_campaign,160) || null, campaign_code: clean(body.campaign_code,120) || null
    };
    const inserted = await supabaseRequest('diagnostic_requests', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(row) });
    if (!inserted.ok) { console.error('submit-diagnostic insert:', await inserted.text()); throw new Error('DIAGNOSTIC_INSERT_FAILED'); }
    const records = await inserted.json();
    if (!records[0]?.id) throw new Error('DIAGNOSTIC_ID_MISSING');
    try { const attributionEvent = await supabaseRequest('prospect_attribution_events',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({phone:profilePhone,source:row.lead_source_first,captured_from:'diagnostic',consent_contact:true,utm_source:row.utm_source,utm_medium:row.utm_medium,utm_campaign:row.utm_campaign,campaign_code:row.campaign_code})}); if(!attributionEvent.ok)console.error('diagnostic attribution event not recorded:',await attributionEvent.text()); } catch(error) { console.error('diagnostic attribution event unavailable:',error.message); }
    return json(201, { ok: true, diagnostic_request_id: records[0].id, reference, amount: 1000, payment_status: 'pending', message: 'Demande enregistrée. Vous pouvez maintenant déclarer le paiement de 1 000 F CFA dans votre espace candidat.' }, headers);
  } catch (error) {
    console.error('submit-diagnostic:', error.message);
    return json(503, { ok: false, error: 'Service d’Auscultation indisponible. Aucun paiement ni accès n’a été enregistré.' }, headers);
  }
}
