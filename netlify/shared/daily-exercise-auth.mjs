import { createHmac } from 'node:crypto';
import { supabaseRequest } from './payment-core.mjs';

export async function getVerifiedExerciseVisitor(event) {
  const token = String(event.headers?.authorization || event.headers?.Authorization || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { ok: false, statusCode: 401, error: 'Connectez-vous avec votre adresse e-mail et votre mot de passe.' };
  const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw new Error('SERVER_CONFIG_MISSING');
  const response = await fetch(base + '/auth/v1/user', { headers: { apikey: key, Authorization: 'Bearer ' + token } });
  if (!response.ok) return { ok: false, statusCode: 401, error: 'Session invalide ou expirée. Reconnectez-vous.' };
  const user = await response.json();
  if (!user?.id || !user.email || !user.email_confirmed_at) return { ok: false, statusCode: 403, error: 'Vérifiez votre adresse e-mail avant d’accéder aux exercices.' };
  const profileResponse = await supabaseRequest('profiles?id=eq.' + encodeURIComponent(user.id) + '&select=id,role,access_mode&limit=1');
  if (!profileResponse.ok) throw new Error('PROFILE_LOOKUP_FAILED');
  const profile = (await profileResponse.json())[0];
  if (!profile || !['candidate', 'admin'].includes(profile.role) || profile.access_mode !== 'active') return { ok: false, statusCode: 403, error: 'Accès aux exercices réservé aux comptes candidats actifs.' };
  const secret = process.env.DAILY_EXERCISE_HMAC_SECRET;
  if (!secret || secret.length < 32) throw new Error('DAILY_EXERCISE_HMAC_SECRET_MISSING');
  const visitorKeyHash = createHmac('sha256', secret).update(user.email.trim().toLowerCase()).digest('hex');
  return { ok: true, user, email: user.email.toLowerCase(), visitorKeyHash };
}
