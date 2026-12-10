import { json, cors } from '../shared/payment-core.mjs';
export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS');
  if (!headers) return json(403, { ok:false, error:'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode:204, headers, body:'' };
  return json(410, { ok:false, error:'La vérification par téléphone et SMS est désactivée. Connectez-vous avec votre adresse e-mail et votre mot de passe.' }, headers);
}
