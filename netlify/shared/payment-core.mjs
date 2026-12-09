import { randomBytes, createHash } from 'node:crypto';
export const SERVICES = Object.freeze({
  inscription:{label:'Inscription',amount:2000}, scolarite:{label:'Scolarité',amount:20000},
  auscultation:{label:'Auscultation',amount:1000}, coffre_fort:{label:'Coffre-fort',amount:1000},
  guides_premium:{label:'Guides Premium',amount:5000}
});
export const PROVIDERS = Object.freeze({wave:'Wave',mtn_momo:'MTN Mobile Money',orange_money:'Orange Money'});
export const json=(statusCode,body,headers={})=>({statusCode,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers},body:JSON.stringify(body)});
export const makeReference=()=>`LSP-${Date.now().toString(36).toUpperCase()}-${randomBytes(8).toString('hex').toUpperCase()}`;
export const newAccessToken=()=>randomBytes(32).toString('base64url');
export const hashToken=(token)=>createHash('sha256').update(token).digest('hex');
export function normalizeCiPhone(input){const d=String(input||'').replace(/\D/g,'');const n=d.startsWith('225')?d.slice(3):d;if(!/^(01|05|07)\d{8}$/.test(n))throw new Error('Saisissez un numéro ivoirien valide à 10 chiffres.');return `+225${n}`;}
export async function supabaseRequest(path,options={}){const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;if(!process.env.SUPABASE_URL||!key)throw new Error('SUPABASE_SERVER_CONFIG_MISSING');const headers={apikey:key,'Content-Type':'application/json',...(options.headers||{})};
// Les clés secrètes sb_secret_* ne sont pas des JWT : ne jamais les envoyer en Bearer.
if(!key.startsWith('sb_secret_'))headers.Authorization=`Bearer ${key}`;
return fetch(`${process.env.SUPABASE_URL.replace(/\/$/,'')}/rest/v1/${path}`,{...options,headers});}
export function cors(event,methods='GET, POST, OPTIONS'){const configured=(process.env.ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);const allowed=configured.length?configured:['https://ls-psychopeda-test.netlify.app'];const origin=event.headers?.origin||event.headers?.Origin||'';if(!allowed.length||!origin||!allowed.includes(origin))return null;return {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization, X-Payment-Access-Token, Idempotency-Key','Access-Control-Allow-Methods':methods,'Vary':'Origin'};}
export async function mtnAccess(){const k=process.env.MTN_COLLECTION_SUBSCRIPTION_KEY,u=process.env.MTN_API_USER,a=process.env.MTN_API_KEY;if(!k||!u||!a)throw new Error('MTN_NOT_CONFIGURED');const base=process.env.MTN_API_BASE||'https://sandbox.momodeveloper.mtn.com';const r=await fetch(`${base}/collection/token/`,{method:'POST',headers:{Authorization:`Basic ${Buffer.from(`${u}:${a}`).toString('base64')}`,'Ocp-Apim-Subscription-Key':k}});const j=await r.json().catch(()=>({}));if(!r.ok||!j.access_token)throw new Error('MTN_AUTH_FAILED');return {base,key:k,token:j.access_token,target:process.env.MTN_TARGET_ENVIRONMENT||'sandbox'};}
