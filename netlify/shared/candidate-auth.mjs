import { supabaseRequest } from './payment-core.mjs';
import { UUID_PATTERN } from './manual-payment-contract.mjs';

export async function authenticateCandidate(event) {
  const token = String(event.headers?.authorization || event.headers?.Authorization || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { ok: false, statusCode: 401, error: 'Session candidat requise.' };
  const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw new Error('SERVER_CONFIG_MISSING');
  const who = await fetch(base + '/auth/v1/user', { headers: { apikey: key, Authorization: 'Bearer ' + token } });
  if (!who.ok) return { ok: false, statusCode: 401, error: 'Session invalide ou expirée.' };
  const user = await who.json();
  if (!user?.id || !UUID_PATTERN.test(user.id)) return { ok: false, statusCode: 401, error: 'Utilisateur non authentifié.' };
  if (!user.email || !user.email_confirmed_at) return { ok: false, statusCode: 403, error: 'Adresse e-mail non vérifiée.' };
  const email = String(user.email).trim().toLowerCase();
  const profileResponse = await supabaseRequest('profiles?id=eq.' + encodeURIComponent(user.id) + '&select=id,email,role,access_mode&limit=1');
  if (!profileResponse.ok) throw new Error('PROFILE_LOOKUP_FAILED');
  const profile = (await profileResponse.json())[0];
  if (!profile || profile.role !== 'candidate') return { ok: false, statusCode: 403, error: 'Compte candidat requis.' };
  if (profile.email && profile.email.toLowerCase() !== email) return { ok: false, statusCode: 403, error: 'L’adresse e-mail du profil ne correspond pas au compte authentifié.' };
  return { ok: true, user, profile: { ...profile, email }, email, token };
}
