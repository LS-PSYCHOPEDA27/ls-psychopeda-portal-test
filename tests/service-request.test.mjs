import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePublicServiceRequest } from '../netlify/shared/service-request-contract.mjs';

const base = { service_type:'registration', full_name:'Awa Koffi', email:'awa@example.ci', target_exam:'CAP Instituteur', consent_contact:true };

test('demande publique inscription applique le tarif serveur', () => {
  const result = validatePublicServiceRequest(base);
  assert.equal(result.ok, true);
  assert.equal(result.row.expected_amount, 2000);
  assert.equal(result.row.phone, undefined);
  assert.equal(result.row.email, 'awa@example.ci');
  assert.equal(result.row.payment_status, 'pending');
});

test('demande publique exige un e-mail valide et le consentement', () => {
  assert.equal(validatePublicServiceRequest({...base,email:''}).ok, false);
  assert.equal(validatePublicServiceRequest({...base,consent_contact:false}).ok, false);
  assert.equal(validatePublicServiceRequest({...base,email:'pas-un-email'}).ok, false);
});

test('demande publique n’accepte que les services et montants autorisés', () => {
  for (const [service_type, amount] of [['registration',2000],['diagnostic',1000],['plan_cadenas',1000],['premium_guide',5000],['moteur_urgence',1000],['coffre_fort',1000]]) {
    const result = validatePublicServiceRequest({...base,service_type});
    assert.equal(result.ok, true);
    assert.equal(result.row.expected_amount, amount);
  }
  assert.equal(validatePublicServiceRequest({...base,service_type:'unknown'}).ok, false);
  assert.equal(validatePublicServiceRequest({...base,target_exam:''}).ok, false);
});
