import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateAdmin } from '../shared/admin-auth.mjs';
const clean=(v,max)=>String(v??'').trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,max);
const subjects=new Set(['logique','sgfp','psychopedagogie','opaj','culture_generale']);
const types=new Set(['cours','correction','methodologie','evaluation','rattrapage']);
const providers=new Set(['unconfigured','self_hosted','youtube_unlisted','vimeo','other']);
export async function handler(event){
 const headers=cors(event,'POST,OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};if(event.httpMethod!=='POST')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
 let input;try{input=JSON.parse(event.body||'{}');}catch{return json(400,{ok:false,error:'Données invalides.'},headers);}
 const title=clean(input.title,180),description=clean(input.description,3000),subject=clean(input.subject,40),formation=clean(input.formation,160),contentType=clean(input.content_type,40),provider=clean(input.provider,40),url=clean(input.playback_url,2000),access=clean(input.access_level,20),position=Number(input.position||0),id=clean(input.video_id,50);
 if(title.length<3||!subjects.has(subject)||!types.has(contentType)||!providers.has(provider)||!['free','partial','full'].includes(access)||!Number.isInteger(position)||position<0)return json(400,{ok:false,error:'Vérifiez le titre, la matière, le type, le fournisseur, le niveau d’accès et l’ordre.'},headers);
 if(url&&!/^https:\/\//i.test(url))return json(400,{ok:false,error:'L’URL de lecture doit utiliser HTTPS.'},headers);
 const published=input.is_published===true;if(published&&(provider==='unconfigured'||!url))return json(400,{ok:false,error:'La vidéo ne peut pas être publiée avant le choix du fournisseur et de l’URL de lecture HTTPS.'},headers);
 if(['partial','full'].includes(access)&&!formation)return json(400,{ok:false,error:'Une formation doit être renseignée pour une vidéo protégée.'},headers);
 try{const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
  const row={title,description:description||null,subject,formation:formation||null,content_type:contentType,provider,playback_url:url||null,access_level:access,is_published:published,position,created_by:auth.user.id,updated_at:new Date().toISOString()};
  const path=id?`video_library?id=eq.${encodeURIComponent(id)}`:'video_library';const r=await supabaseRequest(path,{method:id?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(row)});if(!r.ok){console.error('admin-upsert-video:',await r.text());throw new Error('VIDEO_SAVE_FAILED');}const saved=await r.json();if(!saved.length)return json(404,{ok:false,error:'Vidéo introuvable.'},headers);
  await supabaseRequest('admin_audit_log',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({table_name:'video_library',record_id:saved[0].id,action:id?'updated':'created',actor_user_id:auth.user.id,new_data:{title,subject,formation,provider,access_level:access,is_published:published}})});
  return json(200,{ok:true,video:saved[0]},headers);
 }catch(error){console.error('admin-upsert-video:',error.message);return json(503,{ok:false,error:'Enregistrement vidéo impossible.'},headers);}
}
