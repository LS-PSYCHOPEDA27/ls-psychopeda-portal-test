import {createHash,randomUUID} from 'node:crypto';
import {SERVICES,PROVIDERS,json,makeReference,hashToken,normalizeCiPhone,supabaseRequest,cors,mtnAccess} from '../shared/payment-core.mjs';
import {rateLimit,claimIdempotency,attachIdempotency,releaseIdempotency,hmacAccessToken} from '../shared/payment-guards.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');
const getClientIp = event => String(event.headers?.['x-nf-client-connection-ip'] || event.headers?.['x-forwarded-for']?.split(',')[0] || 'unknown').trim().slice(0,128);
async function wave({amount,phone,reference,origin}) {
  if(!process.env.WAVE_API_KEY) throw new Error('WAVE_NOT_CONFIGURED');
  const base=process.env.WAVE_API_BASE||'https://api.wave.com';
  const r=await fetch(`${base}/v1/checkout/sessions`,{method:'POST',headers:{Authorization:`Bearer ${process.env.WAVE_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({amount:String(amount),currency:'XOF',client_reference:reference,restrict_payer_mobile:phone,success_url:`${origin}/?paiement=retour&reference=${encodeURIComponent(reference)}`,error_url:`${origin}/?paiement=echec&reference=${encodeURIComponent(reference)}`})});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.id||!j.wave_launch_url) throw new Error('WAVE_SESSION_FAILED');
  return {ref:j.id,url:j.wave_launch_url,status:j.payment_status||'processing',payload:{checkout_status:j.checkout_status||null}};
}
async function mtn({amount,phone,reference}) {
  const {base,key,token,target}=await mtnAccess(); const id=randomUUID();
  if(target!=='sandbox'&&!process.env.MTN_CALLBACK_URL) throw new Error('MTN_CALLBACK_REQUIRED');
  const h={Authorization:`Bearer ${token}`,'X-Reference-Id':id,'X-Target-Environment':target,'Ocp-Apim-Subscription-Key':key,'Content-Type':'application/json'};
  if(process.env.MTN_CALLBACK_URL){const u=new URL(process.env.MTN_CALLBACK_URL);u.searchParams.set('provider_reference',id);if(process.env.MTN_CALLBACK_SECRET)u.searchParams.set('k',process.env.MTN_CALLBACK_SECRET);h['X-Callback-Url']=u.toString();}
  const r=await fetch(`${base}/collection/v1_0/requesttopay`,{method:'POST',headers:h,body:JSON.stringify({amount:String(amount),currency:'XOF',externalId:reference,payer:{partyIdType:'MSISDN',partyId:phone.slice(1)},payerMessage:'Paiement LS-PSYCHOPEDA',payeeNote:reference})});
  if(r.status!==202) throw new Error('MTN_REQUEST_FAILED');
  return {ref:id,url:null,status:'PENDING',payload:{target_environment:target}};
}
export async function handler(event) {
  const h=cors(event,'POST, OPTIONS');
  if(!h) return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS') return {statusCode:204,headers:h,body:''};
  if(event.httpMethod!=='POST') return json(405,{ok:false,error:'Méthode non autorisée.'},h);
  if(Buffer.byteLength(event.body||'','utf8')>12000) return json(413,{ok:false,error:'Requête trop volumineuse.'},h);
  let d;try{d=JSON.parse(event.body||'{}')}catch{return json(400,{ok:false,error:'Données invalides.'},h)}
  const svc=SERVICES[d.service_code],provider=d.provider;
  if(!svc||!PROVIDERS[provider]) return json(400,{ok:false,error:'Service ou opérateur non reconnu.'},h);
  let phone;try{phone=normalizeCiPhone(d.phone)}catch(e){return json(400,{ok:false,error:e.message},h)}
  const name=typeof d.candidate_name==='string'?d.candidate_name.trim().slice(0,120):'';
  if(name.length<2) return json(400,{ok:false,error:'Nom du candidat obligatoire.'},h);
  const idem=String(event.headers?.['idempotency-key']||event.headers?.['Idempotency-Key']||'');
  if(!/^[A-Za-z0-9_-]{43,128}$/.test(idem)) return json(400,{ok:false,error:'Clé Idempotency-Key absente ou invalide.'},h);
  const canonical=JSON.stringify({service_code:d.service_code,provider,phone,candidate_name:name,diagnostic_reference:String(d.diagnostic_reference||'')});
  const requestHash=digest(canonical);
  try {
    const rl=await rateLimit('create_payment',getClientIp(event),5,300);
    if(!rl.allowed) return json(429,{ok:false,error:'Trop de tentatives. Réessayez plus tard.',retry_after:rl.retryAfter},h);
    const phoneRl=await rateLimit('create_payment',phone,5,300);
    if(!phoneRl.allowed) return json(429,{ok:false,error:'Trop de tentatives pour ce numéro. Réessayez plus tard.',retry_after:phoneRl.retryAfter},h);
    let diagnosticId=null;
    if(d.service_code==='auscultation') {
      if(typeof d.diagnostic_reference!=='string') return json(400,{ok:false,error:'Référence Auscultation obligatoire.'},h);
      const q=await supabaseRequest(`diagnostic_requests?reference=eq.${encodeURIComponent(d.diagnostic_reference)}&select=id,full_name,phone,payment_status&limit=1`);
      if(!q.ok) throw new Error('DIAGNOSTIC_LOOKUP_FAILED');
      const rows=await q.json(); if(!rows.length) return json(404,{ok:false,error:'Demande Auscultation introuvable.'},h);
      const req=rows[0]; let samePhone=false; try{samePhone=normalizeCiPhone(req.phone)===phone}catch{}
      if(String(req.full_name||'').trim().toLocaleLowerCase('fr')!==name.toLocaleLowerCase('fr')||!samePhone) return json(403,{ok:false,error:'Les coordonnées ne correspondent pas à la demande Auscultation.'},h);
      if(req.payment_status!=='pending') return json(409,{ok:false,error:'Cette demande Auscultation n’est plus en attente de paiement.'},h);
      const prior=await supabaseRequest(`payments?diagnostic_request_id=eq.${encodeURIComponent(req.id)}&status=neq.rejected&select=id&limit=1`);
      if(!prior.ok) throw new Error('DIAGNOSTIC_PAYMENT_LOOKUP_FAILED');
      if((await prior.json()).length) return json(409,{ok:false,error:'Un paiement existe déjà pour cette demande Auscultation.'},h);
      diagnosticId=req.id;
    }
    const claim=await claimIdempotency(idem,requestHash);
    if(!claim.sameRequest) return json(409,{ok:false,error:'Cette clé a déjà été utilisée pour une demande différente.'},h);
    const accessToken=hmacAccessToken(idem,requestHash);
    if(!claim.claimed) {
      if(!claim.paymentId) return json(409,{ok:false,error:'Création déjà en cours. Réessayez avec la même clé dans quelques secondes.'},h);
      const old=await supabaseRequest(`payments?id=eq.${encodeURIComponent(claim.paymentId)}&select=reference,status,checkout_url,provider_status,service_label,amount,currency&limit=1`);
      if(!old.ok) throw new Error('IDEMPOTENT_PAYMENT_LOOKUP_FAILED');
      const rows=await old.json(); if(!rows.length) throw new Error('IDEMPOTENT_PAYMENT_MISSING');
      return json(200,{ok:true,reference:rows[0].reference,status:rows[0].status,checkout_url:rows[0].checkout_url,access_token:accessToken,replayed:true,message:'Demande déjà enregistrée; aucun nouveau paiement prestataire créé.'},h);
    }
    const reference=makeReference();
    const row={user_id:null,amount:svc.amount,method:provider,reference,status:'pending',payment_type:d.service_code==='inscription'?'inscription':d.service_code==='scolarite'?'tuition':'other',service_code:d.service_code,service_label:svc.label,candidate_name:name,candidate_phone:phone,currency:'XOF',provider_payload:{},access_token_hash:hashToken(accessToken),...(diagnosticId?{diagnostic_request_id:diagnosticId}:{})};
    const ins=await supabaseRequest('payments',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(row)});
    if(!ins.ok){const err=await ins.text();await releaseIdempotency(claim.keyHash,requestHash).catch(()=>{});if(err.includes('23505'))return json(409,{ok:false,error:'Un paiement actif existe déjà pour cette demande.'},h);throw new Error('PAYMENT_INSERT_FAILED');}
    const inserted=await ins.json(); const paymentId=inserted?.[0]?.id;
    if(!paymentId){await releaseIdempotency(claim.keyHash,requestHash).catch(()=>{});throw new Error('PAYMENT_ID_NOT_RETURNED');}
    if(!await attachIdempotency(claim.keyHash,requestHash,paymentId)) throw new Error('IDEMPOTENCY_ATTACH_FAILED');
    try {
      let p;
      if(process.env.PAYMENT_MODE==='mock') p={ref:`SIM-${reference}`,url:null,status:'SIMULATION_ONLY',payload:{simulation:true,money_movement:false}};
      else if(provider==='wave') p=await wave({amount:svc.amount,phone,reference,origin:process.env.PUBLIC_SITE_URL||'https://ls-psychopeda-portal.netlify.app'});
      else if(provider==='mtn_momo') p=await mtn({amount:svc.amount,phone,reference});
      else throw new Error('ORANGE_API_CONFIGURATION_REQUIRED');
      const upd=await supabaseRequest(`payments?id=eq.${encodeURIComponent(paymentId)}`,{method:'PATCH',body:JSON.stringify({provider_reference:p.ref,checkout_url:p.url,provider_status:p.status,provider_payload:p.payload})});
      if(!upd.ok) throw new Error('PAYMENT_METADATA_SAVE_FAILED');
      return json(201,{ok:true,reference,status:'pending',checkout_url:p.url,access_token:accessToken,simulation:process.env.PAYMENT_MODE==='mock',message:'Paiement enregistré en attente. La confirmation et le déblocage restent soumis à vérification.'},h);
    } catch(e) {
      await supabaseRequest(`payments?id=eq.${encodeURIComponent(paymentId)}`,{method:'PATCH',body:JSON.stringify({provider_status:e.message||'PROVIDER_ERROR'})}).catch(()=>{});
      const config=['WAVE_NOT_CONFIGURED','MTN_NOT_CONFIGURED','MTN_CALLBACK_REQUIRED','ORANGE_API_CONFIGURATION_REQUIRED'].includes(e.message);
      return json(config?409:502,{ok:false,reference,status:'pending',access_token:accessToken,error:config?'Opérateur non configuré. Le paiement reste en attente.':'Échec d’initialisation opérateur. Aucun accès n’a été débloqué.'},h);
    }
  } catch(e) { console.error('create-payment-intent:',e.message); return json(503,{ok:false,error:'Service de paiement momentanément indisponible.'},h); }
}
