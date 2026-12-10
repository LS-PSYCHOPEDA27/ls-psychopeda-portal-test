import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=(Deno.env.get("SUPABASE_URL")??"").replace(/\/$/,"");
function serverKey():string{
 const raw=Deno.env.get("SUPABASE_SECRET_KEYS");
 if(raw){try{const p=JSON.parse(raw);const v=p.default??Object.values(p)[0];if(typeof v==="string"&&v.length>20)return v;}catch{}}
 const explicit=Deno.env.get("SUPABASE_SECRET_KEY");if(explicit)return explicit;
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(legacy)return legacy;
 throw new Error("SERVER_KEY_UNAVAILABLE");
}
const KEY=serverKey();
function reply(status:number,body:Record<string,unknown>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});}
async function db(path:string,init:RequestInit={}){const h=new Headers(init.headers);h.set("apikey",KEY);h.set("Content-Type","application/json");if(!KEY.startsWith("sb_secret_"))h.set("Authorization",`Bearer ${KEY}`);return fetch(`${BASE}/rest/v1/${path}`,{...init,headers:h});}
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."});
 const suppliedKey=req.headers.get("apikey")??"";
 const authorization=req.headers.get("authorization")??"";
 if(suppliedKey!==KEY||authorization!==`Bearer ${KEY}`)return reply(401,{ok:false,error:"Accès interne uniquement."});
 const apiKey=Deno.env.get("RESEND_API_KEY")??"";
 const from=Deno.env.get("RESEND_FROM_EMAIL")??"";
 if(!apiKey||!from)return reply(503,{ok:false,error:"Fournisseur d’e-mail non configuré. Les notifications restent en attente dans la file sécurisée."});
 try{
  const pending=await db("email_notification_outbox?status=in.(pending,failed)&attempt_count=lt.5&select=id,recipient_emails,subject,body_text,attempt_count&order=created_at.asc&limit=20");
  if(!pending.ok)throw new Error("OUTBOX_READ_FAILED");
  const items=await pending.json();let sent=0,failed=0;
  for(const item of items){
   const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":`Bearer ${apiKey}`,"Content-Type":"application/json"},body:JSON.stringify({from,to:item.recipient_emails,subject:item.subject,text:item.body_text})});
   if(response.ok){
    const update=await db(`email_notification_outbox?id=eq.${encodeURIComponent(item.id)}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"sent",sent_at:new Date().toISOString(),attempt_count:Number(item.attempt_count||0)+1,last_error:null})});
    if(!update.ok)throw new Error("OUTBOX_SENT_UPDATE_FAILED");
    sent++;
   }else{
    const detail=(await response.text()).slice(0,500);
    await db(`email_notification_outbox?id=eq.${encodeURIComponent(item.id)}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"failed",attempt_count:Number(item.attempt_count||0)+1,last_error:`RESEND_${response.status}: ${detail}`})});
    failed++;
   }
  }
  return reply(200,{ok:true,processed:items.length,sent,failed});
 }catch(error){console.error("dispatch-email-notifications",error instanceof Error?error.message:"UNKNOWN");return reply(503,{ok:false,error:"Envoi des notifications momentanément indisponible."});}
});