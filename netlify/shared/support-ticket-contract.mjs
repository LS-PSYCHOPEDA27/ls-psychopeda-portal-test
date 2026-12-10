const clean = (value, max) => String(value ?? '').trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
const CATEGORIES = new Set(['compte_email','compte_otp','inscription','paiement','acces_cours','document','service','technique','autre']);
const STATUSES = new Set(['received','in_progress','waiting_candidate','resolved','closed']);
export function validateSupportTicket(input = {}) {
  const category = clean(input.category, 40);
  const subject = clean(input.subject, 180);
  const description = clean(input.description, 5000);
  if (!CATEGORIES.has(category)) return { ok: false, error: 'Catégorie de demande invalide.' };
  if (subject.length < 4) return { ok: false, error: 'Objet trop court.' };
  if (description.length < 5) return { ok: false, error: 'Décrivez votre difficulté en quelques mots.' };
  return { ok: true, row: { category, subject, description, priority: 'normal', status: 'received' } };
}
export function validateSupportReply(input = {}) {
  const ticketId = clean(input.ticket_id, 50);
  const message = clean(input.message, 5000);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ticketId)) return { ok: false, error: 'Référence de ticket invalide.' };
  if (message.length < 1) return { ok: false, error: 'Le message est vide.' };
  return { ok: true, row: { ticket_id: ticketId, message } };
}
export function validateSupportStatus(input = {}) {
  const status = clean(input.status, 40);
  const note = clean(input.note, 5000);
  if (!STATUSES.has(status)) return { ok: false, error: 'Statut de ticket invalide.' };
  return { ok: true, row: { status, note } };
}
