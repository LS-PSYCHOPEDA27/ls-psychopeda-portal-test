import { supabaseRequest } from './payment-core.mjs';

export async function queueAndDispatchNotification(input) {
  const recipients = ['ls-psychopeda.contact@gmail.com', 'agnimeladouaikpajb8@gmail.com'];
  const queued = await supabaseRequest('email_notification_outbox', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ ...input, recipient_emails: recipients, status: 'pending' })
  });
  if (!queued.ok) throw new Error('EMAIL_NOTIFICATION_QUEUE_FAILED');
  const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) return { queued: true, sent: false };
  const dispatch = await fetch(`${base}/functions/v1/dispatch-email-notifications`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: '{}'
  });
  return { queued: true, sent: dispatch.ok };
}
