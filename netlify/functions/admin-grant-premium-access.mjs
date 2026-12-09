import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateAdmin } from '../shared/admin-auth.mjs';
import { UUID_PATTERN } from '../shared/manual-payment-contract.mjs';

export async function handler(event){
  const headers=cors(event,'POST, OPTIONS');
  if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  let body;try{body=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
  const paymentId=String(body.payment_id||'');const documentId=String(body.document_id||'');
  if(!UUID_PATTERN.test(paymentId)||!UUID_PATTERN.test(documentId))return json(400,{ok:false,error:'Paiement ou document invalide.'},headers);
  try{
    const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const result=await supabaseRequest('rpc/admin_grant_premium_access',{method:'POST',body:JSON.stringify({p_payment_id:paymentId,p_document_id:documentId,p_admin_id:auth.user.id,p_expires_at:null})});
    if(!result.ok){const detail=await result.text();if(detail.includes('payment_not_confirmed'))return json(409,{ok:false,error:'Le paiement doit être confirmé avant l’ouverture du Coffre-fort.'},headers);if(detail.includes('payment_not_premium'))return json(400,{ok:false,error:'Ce paiement ne concerne pas un service Premium.'},headers);throw new Error('PREMIUM_GRANT_FAILED');}
    return json(200,{ok:true,payment_id:paymentId,document_id:documentId,message:'Accès Premium accordé et inscrit dans le journal administratif.'},headers);
  }catch(error){console.error('admin-grant-premium-access:',error.message);return json(503,{ok:false,error:'Attribution Premium indisponible. Vérifiez la migration locale.'},headers);}
}
