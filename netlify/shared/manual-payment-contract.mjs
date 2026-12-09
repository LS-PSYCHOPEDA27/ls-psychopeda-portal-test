export const MANUAL_PAYMENT_SERVICES = Object.freeze({
  inscription: { label: 'Inscription', amount: 2000, paymentType: 'inscription', serviceRequestType: 'registration', requiresInscription: true },
  scolarite: { label: 'Scolarité', dynamicAmount: true, paymentType: 'tuition', requiresInscription: true },
  auscultation: { label: 'Auscultation', amount: 1000, paymentType: 'auscultation', requiresDiagnosticRequest: true },
  plan_cadenas: { label: 'PLAN-CADENAS', amount: 1000, paymentType: 'other', serviceRequestType: 'plan_cadenas' },
  moteur_urgence: { label: 'Moteur d’urgence', amount: 1000, paymentType: 'other', serviceRequestType: 'moteur_urgence' },
  coffre_fort: { label: 'Coffre-fort', amount: 1000, paymentType: 'coffre_fort', serviceRequestType: 'coffre_fort' },
  guides_premium: { label: 'Guides Premium', amount: 5000, paymentType: 'guides_premium', serviceRequestType: 'premium_guide' }
});

export const MANUAL_PAYMENT_METHODS = Object.freeze(['manual', 'wave', 'mtn_momo', 'orange_money']);
export const PAYMENT_REFERENCE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]{2,99}$/;
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateManualPaymentInput(input = {}) {
  const serviceCode = String(input.service_code || '');
  const service = MANUAL_PAYMENT_SERVICES[serviceCode];
  if (!service) return { ok: false, error: 'Service non disponible pour le paiement manuel.' };
  const amount = input.amount === undefined && service.amount !== undefined ? service.amount : Number(input.amount);
  const validAmount = service.amount !== undefined ? amount === service.amount : service.dynamicAmount ? amount > 0 && amount <= 250000 : service.amounts.includes(amount);
  if (!Number.isSafeInteger(amount) || !validAmount) return { ok: false, error: 'Montant invalide pour le service sélectionné.' };
  const method = String(input.method || '');
  if (!MANUAL_PAYMENT_METHODS.includes(method)) return { ok: false, error: 'Moyen de paiement invalide.' };
  const proofPath = String(input.proof_path || '');
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|png|jpg|jpeg)$/i.test(proofPath)) return { ok: false, error: 'Chemin de justificatif invalide.' };
  const reference = String(input.reference || '').trim();
  if (!PAYMENT_REFERENCE_PATTERN.test(reference)) return { ok: false, error: 'Référence de transaction obligatoire (3 à 100 caractères alphanumériques ou . _ / -).' };
  const diagnosticRequestId = String(input.diagnostic_request_id || '');
  const serviceRequestId = String(input.service_request_id || '');
  const inscriptionId = String(input.inscription_id || '');
  if (service.requiresDiagnosticRequest && !UUID_PATTERN.test(diagnosticRequestId)) return { ok: false, error: 'Créez d’abord votre demande d’Auscultation.' };
  if (!service.requiresDiagnosticRequest && diagnosticRequestId) return { ok: false, error: 'Demande diagnostique inattendue pour ce service.' };
  if (service.serviceRequestType && !UUID_PATTERN.test(serviceRequestId)) return { ok: false, error: 'Créez d’abord une demande pour ce service.' };
  if (service.requiresInscription && !UUID_PATTERN.test(inscriptionId)) return { ok: false, error: 'Sélectionnez votre inscription avant de déclarer la scolarité.' };
  if (!service.requiresInscription && inscriptionId) return { ok: false, error: 'Inscription inattendue pour ce paiement.' };
  if (!service.serviceRequestType && serviceRequestId) return { ok: false, error: 'Demande de service inattendue pour ce paiement.' };
  return { ok: true, serviceCode, service, amount, method, proofPath, reference, diagnosticRequestId: diagnosticRequestId || null, serviceRequestId: serviceRequestId || null, inscriptionId: inscriptionId || null };
}
