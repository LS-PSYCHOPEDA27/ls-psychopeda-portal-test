import { randomBytes } from 'node:crypto';
import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { rateLimit } from '../shared/payment-guards.mjs';
import { validatePublicServiceRequest } from '../shared/service-request-contract.mjs';

const makeReference = () => `LSR-${Date.now().toString(36).toUpperCase()}-${randomBytes(5).toString('hex').toUpperCase()}`;

export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS');
  if (!headers) return json(403, { ok: false, error: 'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Méthode non autorisée.' }, headers);
  if (Buffer.byteLength(event.body || '', 'utf8') > 6000) return json(413, { ok: false, error: 'Demande trop volumineuse.' }, headers);
  let input;
  try { input = JSON.parse(event.body || '{}'); }
  catch { return json(400, { ok: false, error: 'Données invalides.' }, headers); }
  if (String(input.website || '').trim()) return json(202, { ok: true, message: 'Demande reçue.' }, headers);
  const validated = validatePublicServiceRequest(input);
  if (!validated.ok) return json(400, { ok: false, error: validated.error }, headers);
  try {
    const ip = event.headers?.['x-nf-client-connection-ip'] || event.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown';
    const limit = await rateLimit('diagnostic', `${ip}|${validated.row.email}`, 5, 3600);
    if (!limit.allowed) return json(429, { ok: false, error: 'Trop de demandes depuis cet accès. Réessayez plus tard.' }, { ...headers, 'Retry-After': String(limit.retryAfter) });
    const row = { ...validated.row, reference: makeReference() };
    const inserted = await supabaseRequest('candidate_service_requests', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(row) });
    if (!inserted.ok) { console.error('submit-service-request insert:', await inserted.text()); throw new Error('SERVICE_REQUEST_INSERT_FAILED'); }
    const records = await inserted.json();
    if (!records[0]?.id) throw new Error('SERVICE_REQUEST_ID_MISSING');
    const notificationBody = [
      'Nouvelle demande LS-PSYCHOPEDA',
      `Référence : ${row.reference}`,
      `Service : ${validated.service.label}`,
      `Nom : ${row.full_name}`,
      `E-mail : ${row.email}`,
      `Téléphone de contact : ${row.phone}`,
      `Concours visé : ${row.target_exam || 'Non précisé'}`,
      `Montant attendu : ${validated.service.amount} F CFA`,
      `Message : ${row.details.message || 'Aucun'}`
    ].join('\n');
    const queued = await supabaseRequest('email_notification_outbox', {
      method: 'POST', headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        event_type: 'candidate_service_request',
        source_table: 'candidate_service_requests',
        source_id: records[0].id,
        recipient_emails: ['ls-psychopeda.contact@gmail.com', 'agnimeladouaikpajb8@gmail.com'],
        subject: `[LS-PSYCHOPEDA] ${validated.service.label} — ${row.reference}`,
        body_text: notificationBody,
        status: 'pending'
      })
    });
    if (!queued.ok) throw new Error('EMAIL_NOTIFICATION_QUEUE_FAILED');
    const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (base && key) {
      const dispatch = await fetch(`${base}/functions/v1/dispatch-email-notifications`, {
        method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}'
      });
      if (!dispatch.ok) console.warn('Notification mise en file pour nouvel essai.', dispatch.status);
    }
    if (row.service_type === 'moteur_urgence') {
      const now = new Date().toISOString();
      const campaignResult = await supabaseRequest(`urgent_engine_campaigns?is_active=eq.true&starts_at=lte.${encodeURIComponent(now)}&ends_at=gt.${encodeURIComponent(now)}&select=id,capacity&order=created_at.desc&limit=1`);
      if (campaignResult.ok) {
        const campaigns = await campaignResult.json();
        if (campaigns[0]?.id) {
          const reservation = await supabaseRequest('urgent_engine_reservations', { method:'POST', headers:{Prefer:'return=minimal'}, body:JSON.stringify({campaign_id:campaigns[0].id,service_request_id:records[0].id}) });
          if (!reservation.ok) console.error('urgent engine reservation not queued:',await reservation.text());
        }
      } else console.error('urgent engine campaign lookup unavailable:',await campaignResult.text());
    }
    try { const attribution = await supabaseRequest('prospect_attribution_events', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ phone: row.phone, ...validated.attribution }) }); if (!attribution.ok) console.error('prospect attribution event not recorded:', await attribution.text()); } catch (error) { console.error('prospect attribution event unavailable:', error.message); }
    return json(201, { ok: true, reference: row.reference, service: validated.service.label, expected_amount: validated.service.amount, message: 'Demande enregistrée. La Direction doit encore examiner votre dossier. Cette confirmation ne vaut ni inscription validée ni paiement reçu.' }, headers);
  } catch (error) {
    console.error('submit-service-request:', error.message);
    return json(503, { ok: false, error: 'Enregistrement indisponible. Réessayez ou contactez la Direction.' }, headers);
  }
}
