import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { validateManualPaymentInput } from '../shared/manual-payment-contract.mjs';
import { rateLimit } from '../shared/payment-guards.mjs';
import { authenticateCandidate } from '../shared/candidate-auth.mjs';
import { sendAdminNotification } from '../shared/email-notifications.mjs';

export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS');
  if (!headers) return json(403, { ok: false, error: 'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Méthode non autorisée.' }, headers);
  if (Buffer.byteLength(event.body || '', 'utf8') > 6000) return json(413, { ok: false, error: 'Requête trop volumineuse.' }, headers);
  const bearer = String(event.headers?.authorization || event.headers?.Authorization || '');
  if (!/^Bearer\\s+.+$/i.test(bearer)) return json(401, { ok:false, error:'Connexion candidat requise.' }, headers);

  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch { return json(400, { ok: false, error: 'Données invalides.' }, headers); }
  const validated = validateManualPaymentInput(body);
  if (!validated.ok) return json(400, { ok: false, error: validated.error }, headers);

  try {
    const auth = await authenticateCandidate(event);
    if (!auth.ok) return json(auth.statusCode, { ok: false, error: auth.error }, headers);
    const { user, profile, email } = auth;
    if (!validated.proofPath.startsWith(user.id + '/')) return json(403, { ok: false, error: 'Justificatif non associé à ce compte.' }, headers);

    const duplicateQuery = new URLSearchParams({
      reference: 'eq.' + validated.reference,
      select: 'id,user_id,reference,amount,status,payment_type,service_code,service_request_id,inscription_id',
      limit: '1'
    });
    const duplicate = await supabaseRequest('payments?' + duplicateQuery.toString());
    if (!duplicate.ok) throw new Error('PAYMENT_DUPLICATE_CHECK_FAILED');
    const duplicateRows = await duplicate.json();
    if (duplicateRows[0]?.id) {
      if (duplicateRows[0].user_id !== user.id || duplicateRows[0].amount !== validated.amount || duplicateRows[0].payment_type !== validated.service.paymentType || duplicateRows[0].service_code !== validated.serviceCode || (duplicateRows[0].service_request_id || null) !== validated.serviceRequestId || (duplicateRows[0].inscription_id || null) !== validated.inscriptionId) {
        return json(409, { ok: false, error: 'Cette référence de transaction est déjà utilisée.' }, headers);
      }
      if (duplicateRows[0].status === 'pending') return json(200, { ok: true, duplicate: true, payment: duplicateRows[0], message: 'Cette déclaration est déjà en attente de vérification.' }, headers);
      return json(409, { ok: false, error: 'Cette référence a déjà fait l’objet d’une décision.' }, headers);
    }

    if (validated.diagnosticRequestId) {
      const diagnostic = await supabaseRequest('diagnostic_requests?id=eq.' + encodeURIComponent(validated.diagnosticRequestId) + '&user_id=eq.' + encodeURIComponent(user.id) + '&select=id,user_id,payment_status,request_status&limit=1');
      if (!diagnostic.ok) throw new Error('DIAGNOSTIC_LOOKUP_FAILED');
      const request = (await diagnostic.json())[0];
      if (!request || !['pending','rejected'].includes(request.payment_status) || ['cancelled','completed'].includes(request.request_status)) return json(409, { ok: false, error: 'Demande d’Auscultation introuvable, déjà réglée ou clôturée.' }, headers);
    }

    if (validated.inscriptionId) {
      const inscription = await supabaseRequest('inscriptions?id=eq.' + encodeURIComponent(validated.inscriptionId) + '&user_id=eq.' + encodeURIComponent(user.id) + '&select=id,status,tuition_due,registration_fee&limit=1');
      if (!inscription.ok) throw new Error('INSCRIPTION_LOOKUP_FAILED');
      const ownedInscription = (await inscription.json())[0];
      if (!ownedInscription || !['pending','approved'].includes(ownedInscription.status)) return json(409, { ok: false, error: 'Inscription introuvable ou non éligible au paiement.' }, headers);
      if (validated.serviceCode === 'inscription' && Number(ownedInscription.registration_fee) !== validated.amount) return json(409, { ok: false, error: 'Le montant ne correspond pas aux frais d’inscription fixés pour ce dossier.' }, headers);
      if (validated.serviceCode === 'scolarite') {
        if (ownedInscription.status !== 'approved' || !Number.isSafeInteger(Number(ownedInscription.tuition_due)) || Number(ownedInscription.tuition_due) <= 0) return json(409, { ok: false, error: 'La scolarité ne peut être réglée qu’après approbation du dossier et fixation du montant dû.' }, headers);
        const paidResult = await supabaseRequest('payments?user_id=eq.' + encodeURIComponent(user.id) + '&inscription_id=eq.' + encodeURIComponent(validated.inscriptionId) + '&payment_type=eq.tuition&status=eq.confirmed&select=amount');
        if (!paidResult.ok) throw new Error('INSCRIPTION_PAYMENT_TOTAL_FAILED');
        const paidRows = await paidResult.json();
        const paid = paidRows.reduce((sum,row)=>sum+Number(row.amount||0),0);
        const due = Number(ownedInscription.tuition_due);
        const remaining = due-paid;
        const allowed = paid===0 ? [Math.ceil(due/2),due] : [remaining];
        if (remaining<=0 || !allowed.includes(validated.amount)) return json(409,{ok:false,error:'Montant non conforme. Reste à payer : '+Math.max(0,remaining).toLocaleString('fr-FR')+' F CFA.'},headers);
      }
    }

    if (validated.serviceRequestId) {
      const expectedType = validated.service.serviceRequestType;
      const serviceRequest = await supabaseRequest('candidate_service_requests?id=eq.' + encodeURIComponent(validated.serviceRequestId) + '&service_type=eq.' + encodeURIComponent(expectedType) + '&email=eq.' + encodeURIComponent(email) + '&payment_status=in.(pending,rejected)&request_status=in.(received,in_review)&select=id,service_type,email,expected_amount&limit=1');
      if (!serviceRequest.ok) throw new Error('SERVICE_REQUEST_LOOKUP_FAILED');
      const request = (await serviceRequest.json())[0];
      if (!request || Number(request.expected_amount) !== validated.amount) return json(409, { ok: false, error: 'Demande de service introuvable, déjà réglée ou montant incohérent.' }, headers);
    }

    const rate = await rateLimit('create_payment', user.id, 10, 3600);
    if (!rate.allowed) return json(429, { ok: false, error: 'Trop de déclarations de paiement. Réessayez plus tard.' }, { ...headers, 'Retry-After': String(rate.retryAfter) });

    const row = {
      user_id: user.id, amount: validated.amount, method: validated.method, reference: validated.reference,
      status: 'pending', payment_type: validated.service.paymentType, service_code: validated.serviceCode,
      service_label: validated.service.label, proof_path: validated.proofPath,
      ...(validated.diagnosticRequestId ? { diagnostic_request_id: validated.diagnosticRequestId } : {}),
      ...(validated.serviceRequestId ? { service_request_id: validated.serviceRequestId } : {}),
      ...(validated.inscriptionId ? { inscription_id: validated.inscriptionId } : {}),
      submitted_at: new Date().toISOString()
    };
    const inserted = await supabaseRequest('payments', { method:'POST', headers:{Prefer:'return=representation'}, body:JSON.stringify(row) });
    if (!inserted.ok) {
      const detail = await inserted.text();
      if (inserted.status === 409 || detail.includes('payments_reference_key')) return json(409, { ok:false, error:'Cette référence de transaction est déjà enregistrée.' }, headers);
      if (detail.includes('payments_one_live_service_request')) return json(409, { ok:false, error:'Une déclaration de paiement est déjà en attente pour cette demande.' }, headers);
      if (detail.includes('payments_one_live_diagnostic_request')) return json(409, { ok:false, error:'Un paiement est déjà en attente pour cette demande d’Auscultation.' }, headers);
      console.error('submit-manual-payment insert:', detail); throw new Error('PAYMENT_INSERT_FAILED');
    }
    const records = await inserted.json();
    if (!records[0]?.id) throw new Error('PAYMENT_ID_MISSING');
    const mail = await sendAdminNotification({ eventType:'candidate_manual_payment_submission', sourceTable:'payments', sourceId:records[0].id,
      subject:'Justificatif de paiement reçu — LS-PSYCHOPEDA',
      text:['Nouveau justificatif de paiement candidat.','Candidat : '+(profile.display_name||email),'E-mail : '+email,'Service : '+validated.service.label,'Montant : '+validated.amount+' F CFA','Moyen : '+validated.method,'Référence : '+validated.reference].join('\n') });
    return json(201, {
      ok:true, payment:{id:records[0].id,reference:validated.reference,amount:validated.amount,status:'pending'},
      notification_sent:mail.sent, notification_reason:mail.reason||null,
      message:'Justificatif transmis. Le paiement attend la vérification de la Direction ; aucun accès n’est débloqué à ce stade.'
    }, headers);
  } catch (error) {
    console.error('submit-manual-payment:', error.message);
    return json(503, { ok:false, error:'Transmission impossible pour le moment. Aucun accès n’a été débloqué.' }, headers);
  }
}
