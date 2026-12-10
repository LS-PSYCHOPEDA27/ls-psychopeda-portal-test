export const PUBLIC_SERVICE_REQUESTS = Object.freeze({
  registration: { label: 'Demande d’inscription', amount: 2000 },
  diagnostic: { label: 'Auscultation', amount: 1000 },
  plan_cadenas: { label: 'PLAN-CADENAS', amount: 1000 },
  premium_guide: { label: 'Guide Premium', amount: 5000 },
  moteur_urgence: { label: 'Moteur d’urgence (15 places offertes sous réserve de disponibilité)', amount: 1000 },
  coffre_fort: { label: 'Coffre-fort Premium', amount: 1000 }
});

const clean = (value, max = 160) => String(value ?? '').trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
const LEAD_SOURCES = new Set(['FACEBOOK','YOUTUBE','WHATSAPP','SMS','EMAIL','SITE_WEB','PARRAINAGE','AUTRE','NON_IDENTIFIE']);

export function validatePublicServiceRequest(input = {}) {
  const serviceType = clean(input.service_type, 40);
  const service = PUBLIC_SERVICE_REQUESTS[serviceType];
  if (!service) return { ok: false, error: 'Service non disponible.' };

  const fullName = clean(input.full_name, 160);
  if (fullName.length < 2) return { ok: false, error: 'Nom et prénom obligatoires.' };

  const digits = clean(input.phone, 30).replace(/\D/g, '');
  const local = digits.startsWith('225') ? digits.slice(3) : digits;
  if (!/^(01|05|07)\d{8}$/.test(local)) return { ok: false, error: 'Numéro ivoirien invalide.' };
  const phone = `+225${local}`;

  const email = clean(input.email, 254).toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: 'Une adresse e-mail valide est obligatoire.' };

  const pathway = clean(input.pathway, 120);
  const targetExam = clean(input.target_exam, 160);
  if (serviceType === 'registration' && targetExam.length < 2) return { ok: false, error: 'Précisez le concours ou la formation visé(e).' };
  const submittedSource = clean(input.lead_source, 30).toUpperCase();
  const leadSource = LEAD_SOURCES.has(submittedSource) ? submittedSource : 'NON_IDENTIFIE';
  const leadSourceDetail = clean(input.lead_source_detail, 160);
  const utm = { utm_source: clean(input.utm_source, 120), utm_medium: clean(input.utm_medium, 120), utm_campaign: clean(input.utm_campaign, 160), campaign_code: clean(input.campaign_code, 120) };
  const details = {
    diploma: clean(input.diploma, 120),
    priority: clean(input.priority, 120),
    message: clean(input.message, 1200),
    consent_contact: input.consent_contact === true
  };
  if (!details.consent_contact) return { ok: false, error: 'Votre accord pour être recontacté est nécessaire.' };

  return { ok: true, row: {
    service_type: serviceType,
    full_name: fullName,
    phone,
    email,
    pathway: pathway || null,
    target_exam: targetExam || null,
    expected_amount: service.amount,
    details,
    request_status: 'received',
    payment_status: 'pending',
    lead_source_first: leadSource, lead_source_last: leadSource, lead_source_detail: leadSourceDetail || null,
    utm_source: utm.utm_source || null, utm_medium: utm.utm_medium || null, utm_campaign: utm.utm_campaign || null, campaign_code: utm.campaign_code || null
  }, service, attribution: { source: leadSource, source_detail: leadSourceDetail || null, email, ...utm, captured_from: serviceType === 'registration' ? 'registration' : 'service', consent_contact: true } };
}
