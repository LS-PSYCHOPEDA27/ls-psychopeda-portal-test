import test from 'node:test';
import assert from 'node:assert/strict';
import { validateManualPaymentInput, MANUAL_PAYMENT_SERVICES } from '../netlify/shared/manual-payment-contract.mjs';

const candidate = '11111111-1111-4111-8111-111111111111';
const proof = `${candidate}/22222222-2222-4222-8222-222222222222.pdf`;

test('contrat manuel accepte inscription et scolarité aux seuils validés', () => {
  for (const [service_code, amount] of [['inscription', 2000], ['scolarite', 10000], ['scolarite', 20000]]) {
    const result = validateManualPaymentInput({ service_code, amount, service_request_id: service_code==='inscription'?'44444444-4444-4444-8444-444444444444':undefined, inscription_id:['inscription','scolarite'].includes(service_code)?'55555555-5555-4555-8555-555555555555':undefined, method: 'wave', reference: 'TX-2026-123', proof_path: proof });
    assert.equal(result.ok, true);
  }
});

test('contrat manuel conserve des types de paiement dédiés', () => {
  assert.equal(MANUAL_PAYMENT_SERVICES.coffre_fort.paymentType, 'coffre_fort');
  assert.equal(MANUAL_PAYMENT_SERVICES.guides_premium.paymentType, 'guides_premium');
  assert.equal(MANUAL_PAYMENT_SERVICES.scolarite.paymentType, 'tuition');
});

test('les services complémentaires ont des montants fixes côté serveur', () => {
  for (const [service_code, amount] of [['auscultation',1000],['plan_cadenas',1000],['moteur_urgence',1000],['coffre_fort',1000],['guides_premium',5000]]) {
    const result = validateManualPaymentInput({ service_code, amount, diagnostic_request_id: service_code === 'auscultation' ? '33333333-3333-4333-8333-333333333333' : undefined, service_request_id: ['plan_cadenas','moteur_urgence','coffre_fort','guides_premium'].includes(service_code) ? '44444444-4444-4444-8444-444444444444' : undefined, method: 'manual', reference: 'REF123', proof_path: proof });
    assert.equal(result.ok, true, service_code);
  }
  assert.equal(validateManualPaymentInput({ service_code:'auscultation', amount:1000, method:'manual', reference:'REF123', proof_path:proof }).ok, false);
  assert.equal(validateManualPaymentInput({ service_code:'plan_cadenas', amount:1000, method:'manual', reference:'REF123', proof_path:proof }).ok, false);
  assert.equal(validateManualPaymentInput({ service_code:'inconnu', amount:1000, method:'manual', reference:'REF123', proof_path:proof }).ok, false);
});

test('contrat accepte un montant dynamique ; le serveur le valide selon l’inscription', () => {
  const result = validateManualPaymentInput({ service_code: 'scolarite', amount: 15000, inscription_id:'55555555-5555-4555-8555-555555555555', method: 'wave', reference: 'REF123', proof_path: proof });
  assert.equal(result.ok, true);
  assert.equal(validateManualPaymentInput({ service_code:'scolarite',amount:0,inscription_id:'55555555-5555-4555-8555-555555555555',method:'wave',reference:'REF123',proof_path:proof }).ok,false);
});

test('refuse moyen de paiement non prévu et référence mal formée', () => {
  const base = { service_code: 'inscription', amount: 2000, service_request_id:'44444444-4444-4444-8444-444444444444', inscription_id:'55555555-5555-4555-8555-555555555555', proof_path: proof };
  assert.equal(validateManualPaymentInput({ ...base, method: 'cash', reference: 'REF123' }).ok, false);
  assert.equal(validateManualPaymentInput({ ...base, method: 'manual', reference: 'x' }).ok, false);
});

test('refuse un justificatif qui ne se trouve pas dans un chemin UUID', () => {
  const result = validateManualPaymentInput({ service_code: 'inscription', amount: 2000, method: 'manual', reference: 'REF123', proof_path: '../other/file.pdf' });
  assert.equal(result.ok, false);
});

test('montant fixe déduit côté serveur lorsque le navigateur ne transmet pas de montant', () => {
  const result = validateManualPaymentInput({ service_code: 'inscription', service_request_id:'44444444-4444-4444-8444-444444444444', inscription_id:'55555555-5555-4555-8555-555555555555', method: 'manual', reference: 'REF-123', proof_path: proof });
  assert.equal(result.ok, true);
  assert.equal(result.amount, 2000);
});
