import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
export async function handler(event){
  const headers=cors(event,'GET, OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});
  if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};
  if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
  try{
    const now=new Date().toISOString();
    const result=await supabaseRequest(`announcements?audience=eq.all&is_published=eq.true&publish_at=lte.${encodeURIComponent(now)}&or=(expires_at.is.null,expires_at.gt.${encodeURIComponent(now)})&select=id,title,body,publish_at,expires_at&order=publish_at.desc&limit=10`);
    if(!result.ok){const detail=await result.text();if(detail.includes('announcements'))return json(503,{ok:false,unavailable:true,error:'Le module des annonces attend encore sa migration.'},headers);throw new Error('ANNOUNCEMENTS_READ_FAILED');}
    return json(200,{ok:true,announcements:await result.json()},headers);
  }catch(error){console.error('public-list-announcements:',error.message);return json(503,{ok:false,error:'Annonces indisponibles.'},headers);}
}
