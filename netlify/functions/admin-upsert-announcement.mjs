import {json,cors,supabaseRequest} from '../shared/payment-core.mjs';
import {authenticateAdmin} from '../shared/admin-auth.mjs';
import {UUID_PATTERN} from '../shared/manual-payment-contract.mjs';
export async function handler(event){
  const headers=cors(event,'POST, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  let body;try{body=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
  const id=body.announcement_id==null?null:String(body.announcement_id);
  if(id&&!UUID_PATTERN.test(id))return json(400,{ok:false,error:'Identifiant d’annonce invalide.'},headers);
  const title=String(body.title||'').trim();const content=String(body.body||'').trim();const audience=String(body.audience||'');
  if(title.length<3||title.length>180||content.length<3||content.length>8000||!['all','candidates'].includes(audience))return json(400,{ok:false,error:'Vérifiez le titre, le contenu et le public cible.'},headers);
  try{const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
    const result=await supabaseRequest('rpc/admin_upsert_announcement',{method:'POST',body:JSON.stringify({p_announcement_id:id,p_title:title,p_body:content,p_audience:audience,p_is_published:body.is_published===true,p_publish_at:body.publish_at||new Date().toISOString(),p_expires_at:body.expires_at||null,p_admin_id:auth.user.id})});
    if(!result.ok){const detail=await result.text();if(detail.includes('announcement_not_found'))return json(404,{ok:false,error:'Annonce introuvable.'},headers);throw new Error('ANNOUNCEMENT_UPSERT_FAILED');}
    return json(200,{ok:true,announcement_id:await result.json(),message:'Annonce enregistrée et journalisée.'},headers);
  }catch(error){console.error('admin-upsert-announcement:',error.message);return json(503,{ok:false,error:'Enregistrement de l’annonce indisponible. Vérifiez la migration.'},headers);}
}
