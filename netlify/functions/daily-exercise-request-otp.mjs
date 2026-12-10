import { json, cors } from '../shared/payment-core.mjs';
// L'authentification SMS est retirée. Les exercices exigent une session e-mail/mot de passe vérifiée.
export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS');
  if (!headers) return json(403, { ok:false, error:'Origine non autorisée.' });
  if (event.httpMethod === 'OPTIONS') return { statusCode:204, headers, body:'' };
  if (event.httpMethod !== 'POST') return json(405, { ok:false, error:'Méthode non autorisée.' }, headers);
  return json(410, { ok:false, error:'La vérification par SMS a été supprimée. Connectez-vous avec votre adresse e-mail et votre mot de passe.' }, headers);
}
