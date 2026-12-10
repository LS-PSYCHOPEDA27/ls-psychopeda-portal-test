import { supabaseRequest } from './payment-core.mjs';
import { UUID_PATTERN } from './manual-payment-contract.mjs';

export async function authenticateCandidate(event) {
  const authorization = String(event.headers?.authorization || event.headers?.Authorization || '');
  const token = authorization.toLowerCase().startsWith('bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return { ok: false, statusCode: 401, error: 'Session candidat requise.' };
  const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw new Error('SERVER_CONFIG_MISSING');
  const who = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
  if (!who.ok) return { ok: false, statusCode: 401, error: 'Session invalide ou expirée.' };
  const user = await who.json();
  if (!user?.id || !UUID_PATTERN.test(user.id) || typeof user.email !== 'string' || !user.email_confirmed_at) {
    return { ok: false, statusCode: 403, error: 'Une adresse e-mail vérifiée est requise.' };
  }
  const email = user.email.trim().toLowerCase();
  const profileResponse = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,role,phone,access_mode&limit=1`);
  if (!profileResponse.ok) throw new Error('PROFILE_LOOKUP_FAILED');
  const profile = (await profileResponse.json())[0];
  if (!profile || profile.role !== 'candidate') return { ok: false, statusCode: 403, error: 'Compte candidat requis.' };
  if (profile.email && String(profile.email).trim().toLowerCase() !== email) {
    return { ok: false, statusCode: 403, error: 'L’adresse e-mail du profil ne correspond pas au compte connecté.' };
  }
  return { ok: true, user, profile, email, token };
}
