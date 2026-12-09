import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, isValidIvoryCoastPhone, formatCfa, paymentStatusLabel, paymentTypeLabel } from '../site/candidate-domain.js';

test('normalise un numéro ivoirien présenté avec des espaces', () => {
  assert.equal(normalizePhone('+225 07 08 61 31 75'), '+2250708613175');
  assert.equal(isValidIvoryCoastPhone('+225 07 08 61 31 75'), true);
});

test('refuse un numéro qui ne respecte pas le format +225 et 10 chiffres', () => {
  assert.equal(isValidIvoryCoastPhone('0708613175'), false);
  assert.equal(isValidIvoryCoastPhone('+225708613175'), false);
  assert.equal(isValidIvoryCoastPhone('+2260708613175'), false);
});

test('formate les montants et libellés sans supposer la confirmation', () => {
  assert.match(formatCfa(10000), /10/);
  assert.equal(paymentStatusLabel('pending'), 'En attente de vérification');
  assert.equal(paymentStatusLabel('confirmed'), 'Confirmé');
  assert.equal(paymentTypeLabel('tuition'), 'Scolarité');
});
