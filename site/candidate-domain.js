export function normalizePhone(value) {
  return String(value ?? '').replace(/[\s().-]/g, '');
}

export function isValidIvoryCoastPhone(value) {
  return /^\+225\d{10}$/.test(normalizePhone(value));
}

export function formatCfa(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount) + ' F CFA';
}

export function paymentStatusLabel(status) {
  return ({
    pending: 'En attente de vérification',
    confirmed: 'Confirmé',
    rejected: 'Rejeté',
    cancelled: 'Annulé',
    refunded: 'Remboursé'
  })[String(status ?? '').toLowerCase()] ?? 'Statut à vérifier';
}

export function paymentTypeLabel(type) {
  return ({ inscription: 'Inscription', tuition: 'Scolarité', scolarite: 'Scolarité', auscultation: 'Auscultation', coffre_fort: 'Coffre-fort', guides_premium: 'Guides Premium', other: 'Service complémentaire' })[String(type ?? '').toLowerCase()] ?? 'Autre';
}
