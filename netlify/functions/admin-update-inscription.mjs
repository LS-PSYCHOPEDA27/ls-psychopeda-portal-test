import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateAdmin } from '../shared/admin-auth.mjs';
import { UUID_PATTERN } from '../shared/manual-payment-contract.mjs';

export async function handler(event) {
  const headers = cors(event, 'POST, OPTIONS');
  if (!headers) return json(403,{ok:false,error:'Origine non autorisée.'});
  if (event.httpMethod === 'OPTIONS') return {statusCode:204,headers,body:''};
  if (event.httpMethod !== 'POST') return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  let body;
  try { body=JSON.parse(event.body||'{}'); } catch { return json(400,{ok:false,error:'Données invalides.'},headers); }
  const id=String(body.inscription_id||''); const status=String(body.status||'');
  const note=typeof body.note==='string'?body.note.trim().slice(0,500):'';
  const tuitionDue=body.tuition_due==null?null:Number(body.tuition_due);
  const registrationFee=body.registration_fee==null?2000:Number(body.registration_fee);
  if(!UUID_PATTERN.test(id)||!['approved','rejected','pending'].includes(status)||(status==='approved'&&(!Number.isSafeInteger(tuitionDue)||tuitionDue<=0||!Number.isSafeInteger(registrationFee)||registrationFee<0))) return json(400,{ok:false,error:'Identifiant, statut ou montant de formation invalide.'},headers);
  try {
    const auth=await authenticateAdmin(event);
    if(!auth.ok) return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const result=await supabaseRequest('rpc/admin_update_candidate_inscription',{method:'POST',body:JSON.stringify({p_inscription_id:id,p_status:status,p_admin_note:note,p_tuition_due:tuitionDue,p_registration_fee:registrationFee,p_admin_id:auth.user.id})});
    if(!result.ok){const detail=await result.text();if(detail.includes('inscription_not_found'))return json(404,{ok:false,error:'Inscription introuvable.'},headers);throw new Error('INSCRIPTION_UPDATE_FAILED');}
    return json(200,{ok:true,inscription_id:id,status},headers);
  } catch(error){console.error('admin-update-inscription:',error.message);return json(503,{ok:false,error:'Décision sur l’inscription indisponible.'},headers);}
}
