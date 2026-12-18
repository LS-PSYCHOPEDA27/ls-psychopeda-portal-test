import { supabaseRequest } from './payment-core.mjs';

export async function authenticateAdmin(event) {
  const auth = String(event.headers?.authorization || event.headers?.Authorization || '');
  const token = auth.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { ok: false, statusCode: 401, error: 'Session administrateur requise.' };
  const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw new Error('SERVER_CONFIG_MISSING');
  const who = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
  if (!who.ok) return { ok: false, statusCode: 401, error: 'Session invalide.' };
  const user = await who.json();
  if (!user?.id) return { ok: false, statusCode: 401, error: 'Utilisateur non authentifié.' };
  const profile = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role,roles&limit=1`);
  if (!profile.ok) throw new Error('ADMIN_ROLE_LOOKUP_FAILED');
  const rows = await profile.json();
  if (!(Array.isArray(rows[0]?.roles) ? rows[0].roles.includes('admin') : rows[0]?.role === 'admin')) return { ok: false, statusCode: 403, error: 'Droits administrateur requis.' };
  return { ok: true, user, token };
}
