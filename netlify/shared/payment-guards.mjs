import {createHash,createHmac} from 'node:crypto';
import {supabaseRequest} from './payment-core.mjs';

export const sha256 = value => createHash('sha256').update(String(value)).digest('hex');
export function hmacAccessToken(idempotencyKey,requestHash){
  const secret=process.env.PAYMENT_ACCESS_TOKEN_SECRET;
  if(!secret || secret.length<32) throw new Error('PAYMENT_ACCESS_TOKEN_SECRET_MISSING');
  return createHmac('sha256',secret).update(`${idempotencyKey}.${requestHash}`).digest('base64url');
}
export async function rateLimit(scope,identifier,limit,windowSeconds=60){
  const pepper=process.env.RATE_LIMIT_PEPPER;
  if(!pepper || pepper.length<32) throw new Error('RATE_LIMIT_PEPPER_MISSING');
  const keyHash=sha256(`${scope}|${String(identifier).slice(0,256)}|${pepper}`);
  const r=await supabaseRequest('rpc/consume_payment_rate_limit',{method:'POST',body:JSON.stringify({
    p_scope:scope,p_key_hash:keyHash,p_window_seconds:windowSeconds,p_limit:limit
  })});
  if(!r.ok) throw new Error('RATE_LIMIT_BACKEND_FAILED');
  const rows=await r.json(); const row=Array.isArray(rows)?rows[0]:rows;
  return {allowed:!!row?.allowed,retryAfter:Number(row?.retry_after_seconds||windowSeconds)};
}
export async function claimIdempotency(key,requestHash){
  const keyHash=sha256(key);
  const r=await supabaseRequest('rpc/claim_payment_idempotency',{method:'POST',body:JSON.stringify({
    p_key_hash:keyHash,p_request_hash:requestHash,p_expires_at:new Date(Date.now()+86400000).toISOString()
  })});
  if(!r.ok) throw new Error('IDEMPOTENCY_BACKEND_FAILED');
  const rows=await r.json(); const row=Array.isArray(rows)?rows[0]:rows;
  return {claimed:!!row?.claimed,sameRequest:!!row?.same_request,paymentId:row?.payment_id||null,keyHash};
}
export async function attachIdempotency(keyHash,requestHash,paymentId){
  const r=await supabaseRequest('rpc/attach_payment_idempotency',{method:'POST',body:JSON.stringify({
    p_key_hash:keyHash,p_request_hash:requestHash,p_payment_id:paymentId
  })});
  if(!r.ok) throw new Error('IDEMPOTENCY_ATTACH_FAILED');
  return (await r.json())===true;
}

export async function releaseIdempotency(keyHash,requestHash){
 const r=await supabaseRequest('rpc/release_payment_idempotency',{method:'POST',body:JSON.stringify({p_key_hash:keyHash,p_request_hash:requestHash})});
 if(!r.ok) throw new Error('IDEMPOTENCY_RELEASE_FAILED');
 return (await r.json())===true;
}
