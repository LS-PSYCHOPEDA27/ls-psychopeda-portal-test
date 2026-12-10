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
    if (!user.email_confirmed_at || typeof user.email !== 'string') return json(403, { ok: false, error: 'Vérifiez votre adresse e-mail avant de demander une Auscultation.' }, headers);

    const profileRes = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,phone,role&limit=1`);
    if (!profileRes.ok) throw new Error('PROFILE_LOOKUP_FAILED');
    const profile = (await profileRes.json())[0];
    if (!profile || profile.role !== 'candidate') return json(403, { ok: false, error: 'Compte candidat requis.' }, headers);
    const email = String(user.email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(403, { ok: false, error: 'Adresse e-mail du compte invalide.' }, headers);
    if (profile.email && String(profile.email).trim().toLowerCase() !== email) return json(403, { ok: false, error: 'L’adresse e-mail du profil ne correspond pas au compte connecté.' }, headers);
    let contactPhone;
    try { contactPhone = normalizeCiPhone(body.phone || profile.phone); }
    catch { return json(400, { ok: false, error: 'Saisissez un téléphone de contact ivoirien valide.' }, headers); }

    const limit = await rateLimit('diagnostic', `diagnostic:${user.id}`, 3, 86400);
    if (!limit.allowed) return json(429, { ok: false, error: 'Une demande récente existe déjà pour ce compte. Contactez la Direction si nécessaire.' }, { ...headers, 'Retry-After': String(limit.retryAfter) });

    const reference = makeReference();
    const row = {
      user_id: user.id, email, reference, full_name: fullName, diploma, phone: contactPhone,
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
    const queued = await supabaseRequest('email_notification_outbox', {
      method: 'POST', headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        event_type: 'candidate_diagnostic_request', source_table: 'diagnostic_requests', source_id: records[0].id,
        recipient_emails: ['ls-psychopeda.contact@gmail.com', 'agnimeladouaikpajb8@gmail.com'],
        subject: `[LS-PSYCHOPEDA] Nouvelle Auscultation — ${reference}`,
        body_text: [`Référence : ${reference}`, `Nom : ${fullName}`, `E-mail : ${email}`, `Concours : ${targetExam}`, `Diplôme : ${diploma}`, `Priorité : ${priority}`, `Précisions : ${details || 'Aucune'}`, 'Montant : 1 000 F CFA'].join('\n'),
        status: 'pending'
      })
    });
    if (!queued.ok) throw new Error('EMAIL_NOTIFICATION_QUEUE_FAILED');
    const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (base && key) {
      const dispatch = await fetch(`${base}/functions/v1/dispatch-email-notifications`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}' });
      if (!dispatch.ok) console.warn('Notification Auscultation mise en file.', dispatch.status);
    }
    try { const attributionEvent = await supabaseRequest('prospect_attribution_events',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({phone:contactPhone,email,source:row.lead_source_first,captured_from:'diagnostic',consent_contact:true,utm_source:row.utm_source,utm_medium:row.utm_medium,utm_campaign:row.utm_campaign,campaign_code:row.campaign_code})}); if(!attributionEvent.ok)console.error('diagnostic attribution event not recorded:',await attributionEvent.text()); } catch(error) { console.error('diagnostic attribution event unavailable:',error.message); }
    return json(201, { ok: true, diagnostic_request_id: records[0].id, reference, amount: 1000, payment_status: 'pending', message: 'Demande enregistrée. Vous pouvez maintenant déclarer le paiement de 1 000 F CFA dans votre espace candidat.' }, headers);
  } catch (error) {
    console.error('submit-diagnostic:', error.message);
    return json(503, { ok: false, error: 'Service d’Auscultation indisponible. Aucun paiement ni accès n’a été enregistré.' }, headers);
  }
}
