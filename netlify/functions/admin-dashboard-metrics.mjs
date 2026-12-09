import { json, cors, supabaseRequest } from '../shared/payment-core.mjs';
import { authenticateAdmin } from '../shared/admin-auth.mjs';
const countBy=(rows,key)=>rows.reduce((out,row)=>{const value=String(row[key]||'non_renseigne');out[value]=(out[value]||0)+1;return out;},{});
export async function handler(event){
 const headers=cors(event,'GET,OPTIONS');if(!headers)return json(403,{ok:false,error:'Origine non autorisée.'});if(event.httpMethod==='OPTIONS')return{statusCode:204,headers,body:''};if(event.httpMethod!=='GET')return json(405,{ok:false,error:'Méthode non autorisée.'},headers);
 try{const auth=await authenticateAdmin(event);if(!auth.ok)return json(auth.statusCode,{ok:false,error:auth.error},headers);
  const [requestsR,inscriptionsR,paymentsR,ticketsR,leadsR]=await Promise.all([
   supabaseRequest('candidate_service_requests?select=id,service_type,request_status,payment_status,lead_source_first,lead_source_last&order=created_at.desc&limit=5000'),
   supabaseRequest('inscriptions?select=id,status,formation&order=created_at.desc&limit=5000'),
   supabaseRequest('payments?select=id,amount,status,payment_type&order=created_at.desc&limit=5000'),
   supabaseRequest('support_tickets?select=id,status&order=created_at.desc&limit=5000'),
   supabaseRequest('prospect_attribution_events?select=source,campaign_code,created_at&order=created_at.desc&limit=5000')
  ]);
  for(const r of [requestsR,inscriptionsR,paymentsR,ticketsR,leadsR])if(!r.ok)throw new Error('METRICS_QUERY_FAILED');
  const [requests,inscriptions,payments,tickets,leads]=await Promise.all([requestsR.json(),inscriptionsR.json(),paymentsR.json(),ticketsR.json(),leadsR.json()]);
  return json(200,{ok:true,generated_at:new Date().toISOString(),requests:{total:requests.length,by_status:countBy(requests,'request_status'),by_service:countBy(requests,'service_type')},inscriptions:{total:inscriptions.length,by_status:countBy(inscriptions,'status'),by_formation:countBy(inscriptions,'formation')},payments:{total:payments.length,by_status:countBy(payments,'status'),confirmed_amount:payments.filter(p=>p.status==='confirmed').reduce((sum,p)=>sum+Number(p.amount||0),0),pending_count:payments.filter(p=>p.status==='pending').length},support:{total:tickets.length,by_status:countBy(tickets,'status')},leads:{total:leads.length,by_source:countBy(leads,'source'),by_campaign:countBy(leads.filter(l=>l.campaign_code),'campaign_code')}},headers);
 }catch(error){console.error('admin-dashboard-metrics:',error.message);return json(503,{ok:false,error:'Indicateurs indisponibles. Aucun chiffre estimé ne sera affiché.'},headers);}
}
