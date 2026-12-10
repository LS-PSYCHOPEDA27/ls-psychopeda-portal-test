import {json,cors,supabaseRequest} from '../shared/payment-core.mjs';
import {authenticateCandidate} from '../shared/candidate-auth.mjs';
import {sendAdminNotification} from '../shared/email-notifications.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TYPES=new Set(['refund','correction','review','other']);
export async function handler(event){
 const headers=cors(event,'POST,OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
 let b;try{b=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
 const paymentId=String(b.payment_id||''),type=String(b.adjustment_type||''),reason=String(b.reason||'').trim().slice(0,2000),amount=b.amount==null?null:Number(b.amount);
 if(!UUID.test(paymentId)||!TYPES.has(type)||reason.length<5||(amount!==null&&(!Number.isSafeInteger(amount)||amount<=0)))return json(400,{ok:false,error:'Paiement, motif ou montant invalide.'},headers);
 try{
  const a=await authenticateCandidate(event);if(!a.ok)return json(a.statusCode,{ok:false,error:a.error},headers);
  const p=await supabaseRequest('payments?id=eq.'+encodeURIComponent(paymentId)+'&user_id=eq.'+encodeURIComponent(a.user.id)+'&select=id,amount,status&limit=1');if(!p.ok)throw new Error('PAYMENT_LOOKUP_FAILED');
  const payment=(await p.json())[0];if(!payment)return json(404,{ok:false,error:'Paiement introuvable.'},headers);
  if(amount!==null&&amount>Number(payment.amount))return json(400,{ok:false,error:'Le montant demandé dépasse le montant du paiement.'},headers);
  const row={payment_id:paymentId,requested_by:a.user.id,adjustment_type:type,amount,reason,status:'pending'};
  const r=await supabaseRequest('payment_adjustment_requests',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(row)});if(!r.ok)throw new Error('ADJUSTMENT_REQUEST_FAILED');
  const saved=(await r.json())[0];
  const mail=await sendAdminNotification({eventType:'candidate_payment_adjustment_request',sourceTable:'payment_adjustment_requests',sourceId:saved.id,subject:'Demande de réexamen de paiement — LS-PSYCHOPEDA',text:['Nouvelle demande de réexamen.','Candidat : '+(a.profile.display_name||a.email),'E-mail : '+a.email,'Paiement : '+paymentId,'Type : '+type,'Montant demandé : '+(amount??'Non précisé')+' F CFA','Motif : '+reason].join('\n')});
  return json(201,{ok:true,request:{id:saved.id,status:saved.status},notification_sent:mail.sent,notification_reason:mail.reason||null,message:'Votre demande de réexamen a été transmise. Aucun remboursement ni changement de droits n’est automatique.'},headers);
 }catch(e){console.error('candidate-request-payment-adjustment:',e.message);return json(503,{ok:false,error:'Demande de réexamen indisponible.'},headers);}
}
