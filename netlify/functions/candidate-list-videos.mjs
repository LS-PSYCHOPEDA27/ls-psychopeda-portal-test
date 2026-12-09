import { json, cors } from '../shared/payment-core.mjs';
import { authenticateCandidate } from '../shared/candidate-auth.mjs';
export async function handler(event){
 const headers=cors(event,'GET,OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
 try{const auth=await authenticateCandidate(event,{requireVerifiedPhone:false});if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
  const base=process.env.SUPABASE_URL?.replace(/\/$/,'');const publicKey=process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY;if(!base||!publicKey)throw new Error('SUPABASE_PUBLIC_KEY_MISSING');
  const r=await fetch(`${base}/rest/v1/video_library?select=id,title,description,subject,formation,content_type,provider,playback_url,thumbnail_path,access_level,position&is_published=eq.true&order=position.asc`,{headers:{apikey:publicKey,Authorization:`Bearer ${auth.token}`}});
  if(!r.ok){console.error('candidate-list-videos:',await r.text());throw new Error('VIDEO_CATALOG_READ_FAILED');}
  return json(200,{ok:true,videos:await r.json()},headers);
 }catch(error){console.error('candidate-list-videos:',error.message);return json(503,{ok:false,error:'Vidéothèque indisponible ou non configurée.'},headers);}
}
