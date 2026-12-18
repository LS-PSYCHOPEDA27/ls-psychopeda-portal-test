import { supabaseRequest, normalizeCiPhone } from './payment-core.mjs';
import { UUID_PATTERN } from './manual-payment-contract.mjs';

export async function authenticateCandidate(event, { requireVerifiedPhone = false } = {}) {
  const token = String(event.headers?.authorization || event.headers?.Authorization || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { ok: false, statusCode: 401, error: 'Session candidat requise.' };
  const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw new Error('SERVER_CONFIG_MISSING');
  const who = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
  if (!who.ok) return { ok: false, statusCode: 401, error: 'Session invalide ou expirée.' };
  const user = await who.json();
  if (!user?.id || !UUID_PATTERN.test(user.id)) return { ok: false, statusCode: 401, error: 'Utilisateur non authentifié.' };
  if (requireVerifiedPhone && !user.phone_confirmed_at) return { ok: false, statusCode: 403, error: 'Numéro de téléphone vérifié requis.' };
  const profileResponse = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=id,phone,role,roles,access_mode&limit=1`);
  if (!profileResponse.ok) throw new Error('PROFILE_LOOKUP_FAILED');
  const profile = (await profileResponse.json())[0];
  if (!profile || !(Array.isArray(profile.roles) ? profile.roles.includes('candidate') : profile.role === 'candidate')) return { ok: false, statusCode: 403, error: 'Compte candidat requis.' };
  let phone = null;
  if (profile.phone) {
    try { phone = normalizeCiPhone(profile.phone); } catch { phone = null; }
  }
  return { ok: true, user, profile, phone, token };
}
