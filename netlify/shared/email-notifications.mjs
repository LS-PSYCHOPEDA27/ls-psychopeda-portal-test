const RECIPIENTS = ['ls-psychopeda.contact@gmail.com', 'agnimeladouaikpajb8@gmail.com'];

export async function sendAdminNotification({ subject, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) { console.error('EMAIL_NOTIFICATION_NOT_CONFIGURED'); return { sent: false, reason: 'EMAIL_PROVIDER_NOT_CONFIGURED' }; }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: RECIPIENTS, subject: String(subject || 'Nouvelle activité LS-PSYCHOPEDA').slice(0,180), text: String(text || '').slice(0,12000) })
  });
  if (!response.ok) { const detail = await response.text(); console.error('EMAIL_NOTIFICATION_FAILED', response.status, detail.slice(0,500)); return { sent: false, reason: 'EMAIL_PROVIDER_REJECTED' }; }
  return { sent: true };
}
