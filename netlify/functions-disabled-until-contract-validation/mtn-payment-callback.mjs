import {timingSafeEqual,createHash} from 'node:crypto';
import {json,supabaseRequest,mtnAccess} from '../shared/payment-core.mjs';
import {rateLimit} from '../shared/payment-guards.mjs';

function safeEqual(a,b){const x=Buffer.from(String(a));const y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y);}
export async function handler(event){
 if(!['POST','PUT'].includes(event.httpMethod))return json(405,{ok:false,error:'Méthode non autorisée.'});
 const secret=process.env.MTN_CALLBACK_SECRET;
 const supplied=String(event.queryStringParameters?.k||'');
 if(!secret||secret.length<32||!safeEqual(supplied,secret))return json(401,{ok:false,error:'Callback non autorisé.'});
 if(Buffer.byteLength(event.body||'','utf8')>16000)return json(413,{ok:false,error:'Callback trop volumineux.'});
 let body={};try{body=JSON.parse(event.body||'{}')}catch{}
 const ref=String(event.queryStringParameters?.provider_reference||body.referenceId||body.reference_id||'');
 if(!/^[0-9a-f-]{36}$/i.test(ref))return json(400,{ok:false,error:'Référence opérateur invalide.'});
 try{
   const lim=await rateLimit('callback',ref,20,60);
   if(!lim.allowed)return json(429,{ok:false,error:'Trop de notifications.',retry_after:lim.retryAfter});
   const {base,key,token,target}=await mtnAccess();
   const r=await fetch(`${base}/collection/v1_0/requesttopay/${encodeURIComponent(ref)}`,{
     headers:{Authorization:`Bearer ${token}`,'X-Target-Environment':target,'Ocp-Apim-Subscription-Key':key}
   });
   const statusBody=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error('MTN_STATUS_FAILED');
   const lookup=await supabaseRequest(`payments?method=eq.mtn_momo&provider_reference=eq.${encodeURIComponent(ref)}&select=id,status&limit=1`);
   if(!lookup.ok)throw new Error('PAYMENT_LOOKUP_FAILED');
   const rows=await lookup.json();if(!rows.length)return json(404,{ok:false,error:'Paiement introuvable.'});
   const canonical=JSON.stringify({ref,status:String(statusBody.status||'PENDING').toUpperCase()});
   const eventHash=createHash('sha256').update(canonical).digest('hex');
   const ev=await supabaseRequest('payment_callback_events?on_conflict=provider,event_hash',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({
     provider:'mtn_momo',event_hash:eventHash,provider_reference:ref,outcome:'status_checked',processed_at:new Date().toISOString()
   })});
   if(!ev.ok)throw new Error('CALLBACK_JOURNAL_FAILED');
   const s=String(statusBody.status||'PENDING').toUpperCase();
   const normalized=(s==='SUCCESSFUL'||s==='SUCCEEDED')?'SUCCESSFUL_AWAITING_ADMIN':s;
   const upd=await supabaseRequest(`payments?id=eq.${encodeURIComponent(rows[0].id)}&status=eq.pending`,{
     method:'PATCH',body:JSON.stringify({provider_status:normalized})
   });
   if(!upd.ok)throw new Error('PAYMENT_UPDATE_FAILED');
   return json(200,{ok:true,provider_status:normalized,business_status:rows[0].status,access_granted:false});
 }catch(e){console.error('MTN callback:',e.message);return json(503,{ok:false,error:'Vérification différée.'});}
}
