import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSupportTicket, validateSupportReply, validateSupportStatus } from '../netlify/shared/support-ticket-contract.mjs';

test('support ticket requires valid category, subject and description',()=>{
  assert.equal(validateSupportTicket({category:'paiement',subject:'Paiement en attente',description:'Mon reçu reste en attente.'}).ok,true);
  assert.equal(validateSupportTicket({category:'inconnue',subject:'Paiement',description:'Problème de paiement.'}).ok,false);
  assert.equal(validateSupportTicket({category:'paiement',subject:'abc',description:'Détail suffisant'}).ok,false);
  assert.equal(validateSupportTicket({category:'paiement',subject:'Paiement',description:'x'}).ok,false);
});
test('support reply requires UUID and non-empty message',()=>{
  assert.equal(validateSupportReply({ticket_id:'00000000-0000-4000-8000-000000000001',message:'Voici ma réponse.'}).ok,true);
  assert.equal(validateSupportReply({ticket_id:'x',message:'réponse'}).ok,false);
  assert.equal(validateSupportReply({ticket_id:'00000000-0000-4000-8000-000000000001',message:'  '}).ok,false);
});
test('support status is limited to the defined workflow',()=>{
  for(const status of ['received','in_progress','waiting_candidate','resolved','closed']) assert.equal(validateSupportStatus({status}).ok,true);
  assert.equal(validateSupportStatus({status:'deleted'}).ok,false);
});
