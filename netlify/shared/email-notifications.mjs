import { supabaseRequest } from './payment-core.mjs';
const RECIPIENTS = ['ls-psychopeda.contact@gmail.com', 'agnimeladouaikpajb8@gmail.com'];
export async function sendAdminNotification({ subject, text, eventType = 'candidate_platform_message', sourceTable = 'candidate_platform_messages', sourceId = null }) {
  const queued = await supabaseRequest('email_notification_outbox', {
    method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ event_type:eventType, source_table:sourceTable, source_id:sourceId, recipient_emails:RECIPIENTS, subject:String(subject || 'Nouvelle activité LS-PSYCHOPEDA').slice(0,180), body_text:String(text || '').slice(0,12000), status:'pending' })
  });
  if (!queued.ok) { console.error('EMAIL_NOTIFICATION_QUEUE_FAILED', (await queued.text()).slice(0,400)); return { sent:false, queued:false, reason:'EMAIL_QUEUE_FAILED' }; }
  const base = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) return { sent:false, queued:true, reason:'DISPATCH_SERVER_CONFIG_MISSING' };
  try {
    const dispatch = await fetch(base + '/functions/v1/dispatch-email-notifications', { method:'POST', headers:{ apikey:key, Authorization:'Bearer '+key, 'Content-Type':'application/json' }, body:'{}' });
    if (!dispatch.ok) { console.warn('EMAIL_NOTIFICATION_PENDING', dispatch.status); return { sent:false, queued:true, reason:'DISPATCH_PENDING' }; }
    const result = await dispatch.json().catch(()=>({}));
    return { sent:Number(result.sent||0)>0, queued:true, reason:Number(result.sent||0)>0?null:'EMAIL_PROVIDER_PENDING' };
  } catch (error) { console.error('EMAIL_NOTIFICATION_DISPATCH_FAILED', error instanceof Error?error.message:'UNKNOWN'); return { sent:false, queued:true, reason:'DISPATCH_UNAVAILABLE' }; }
}
