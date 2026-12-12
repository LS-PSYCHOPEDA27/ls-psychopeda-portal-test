# Sources Edge Functions — contenus et devoirs administrateur

Projet TEST `efwkgksgpcwjcjbzwtia`. Export en lecture seule du 12 décembre 2026. Ne pas déployer directement depuis ce document.

## admin-list-courses (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC||!BASE.startsWith("https://"))throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const [c,l]=await Promise.all([db("courses?select=id,subject,formation,title,description,access_level,is_published,sort_order,created_at&order=created_at.desc&limit=100"),db("lessons?select=id,course_id,title,body_md,position,access_level,is_published,created_at&order=course_id.asc,position.asc&limit=500")]);if(!c.ok||!l.ok)throw new Error("COURSE_CONTENT_LOOKUP_FAILED");return reply(200,{ok:true,courses:await c.json(),lessons:await l.json()},h);}catch(e){console.error("admin-list-courses",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Gestion des cours et leçons indisponible."},h);}});

```

---

## admin-upsert-course (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC||!BASE.startsWith("https://"))throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}

const subjects=new Set(["logique","sgfp","psychopedagogie","opaj","culture_generale"]),UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>12000)return reply(413,{ok:false,error:"Requête trop volumineuse."},h);let b:Record<string,unknown>;try{b=JSON.parse(raw||"{}");}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const id=b.course_id==null?null:String(b.course_id),subject=String(b.subject??""),formation=String(b.formation??"").trim(),title=String(b.title??"").trim(),description=String(b.description??""),level=String(b.access_level??"");if((id&&!UUID.test(id))||!subjects.has(subject)||!["free","partial","full"].includes(level)||formation.length<2||title.length<3)return reply(400,{ok:false,error:"Vérifiez la matière, le titre et le niveau d’accès."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("rpc/admin_upsert_course",{method:"POST",body:JSON.stringify({p_course_id:id,p_subject:subject,p_formation:formation,p_title:title,p_description:description,p_access_level:level,p_is_published:b.is_published===true,p_sort_order:Number.isInteger(b.sort_order)?b.sort_order:0,p_admin_id:a.user.id})});if(!r.ok)throw new Error("COURSE_UPSERT_FAILED");return reply(200,{ok:true,course_id:await r.json()},h);}catch(e){console.error("admin-upsert-course",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Enregistrement du cours indisponible."},h);}});

```

---

## admin-upsert-lesson (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC||!BASE.startsWith("https://"))throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>50000)return reply(413,{ok:false,error:"Contenu trop volumineux."},h);let b:Record<string,unknown>;try{b=JSON.parse(raw||"{}");}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const id=b.lesson_id==null?null:String(b.lesson_id),courseId=String(b.course_id??""),title=String(b.title??"").trim(),body=String(b.body_md??"").trim(),level=String(b.access_level??"");if((id&&!UUID.test(id))||!UUID.test(courseId)||!["free","partial","full"].includes(level)||title.length<3||body.length<3)return reply(400,{ok:false,error:"Vérifiez le cours, le titre, le contenu et le niveau d’accès."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("rpc/admin_upsert_lesson",{method:"POST",body:JSON.stringify({p_lesson_id:id,p_course_id:courseId,p_title:title,p_body_md:body,p_position:Number.isInteger(b.position)?b.position:0,p_access_level:level,p_is_published:b.is_published===true,p_admin_id:a.user.id})});if(!r.ok)throw new Error("LESSON_UPSERT_FAILED");return reply(200,{ok:true,lesson_id:await r.json()},h);}catch(e){console.error("admin-upsert-lesson",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Enregistrement de la leçon indisponible."},h);}});

```

---

## admin-list-announcements (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC||!BASE.startsWith("https://"))throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("announcements?select=id,title,body,audience,is_published,publish_at,expires_at,created_at,updated_at&order=created_at.desc&limit=100");if(!r.ok)throw new Error("ANNOUNCEMENT_LIST_FAILED");return reply(200,{ok:true,announcements:await r.json()},h);}catch(e){console.error("admin-list-announcements",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Gestion des annonces indisponible."},h);}});

```

---

## admin-upsert-announcement (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC||!BASE.startsWith("https://"))throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${token}`}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(user.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>12000)return reply(413,{ok:false,error:"Requête trop volumineuse."},h);let b:Record<string,unknown>;try{b=JSON.parse(raw||"{}");}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const id=b.announcement_id==null?null:String(b.announcement_id),title=String(b.title??"").trim(),body=String(b.body??"").trim(),audience=String(b.audience??"");if((id&&!UUID.test(id))||title.length<3||title.length>180||body.length<3||body.length>8000||!["all","candidates"].includes(audience))return reply(400,{ok:false,error:"Vérifiez le titre, le contenu et le public cible."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("rpc/admin_upsert_announcement",{method:"POST",body:JSON.stringify({p_announcement_id:id,p_title:title,p_body:body,p_audience:audience,p_is_published:b.is_published===true,p_publish_at:b.publish_at||new Date().toISOString(),p_expires_at:b.expires_at||null,p_admin_id:a.user.id})});if(!r.ok){const detail=await r.text();if(detail.includes("announcement_not_found"))return reply(404,{ok:false,error:"Annonce introuvable."},h);throw new Error("ANNOUNCEMENT_UPSERT_FAILED");}return reply(200,{ok:true,announcement_id:await r.json(),message:"Annonce enregistrée et journalisée."},h);}catch(e){console.error("admin-upsert-announcement",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Enregistrement de l’annonce indisponible."},h);}});

```

---

## admin-list-homework (version 4; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,headers:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...headers}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization","Bearer "+SERVICE);return fetch(BASE.replace(/\/$/,"")+"/rest/v1/"+path,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC)throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(BASE.replace(/\/$/,"")+"/auth/v1/user",{headers:{apikey:PUBLIC,Authorization:"Bearer "+token}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const profile=await db("profiles?id=eq."+encodeURIComponent(user.id)+"&select=role&limit=1");if(!profile.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await profile.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}
Deno.serve(async(req:Request)=>{
  const headers=cors(req.headers.get("origin")??"");
  if(!headers)return new Response("Origine non autorisée.",{status:403});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},headers);
  try{
    const auth=await admin(req);
    if(!auth.ok)return reply(auth.status,{ok:false,error:auth.error},headers);
    const result=await db("homework_assignments?select=*,homework_submissions(id,user_id,status,submission_text,feedback,grade,submitted_at,returned_at)&order=created_at.desc&limit=1000");
    if(!result.ok)throw new Error("HOMEWORK_ADMIN_LIST_FAILED");
    return reply(200,{ok:true,assignments:await result.json()},headers);
  }catch(error){
    console.error("admin-list-homework",error instanceof Error?error.message:"UNKNOWN");
    return reply(503,{ok:false,error:"Gestion des devoirs indisponible."},headers);
  }
});
```

---

## admin-upsert-homework (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(o:string){if(!ORIGINS.has(o))return null;return {"Access-Control-Allow-Origin":o,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(s:number,b:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(b),{status:s,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const h=new Headers(init.headers);h.set("apikey",SERVICE);h.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))h.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers:h});}
async function admin(req:Request){const t=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!t)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC)throw new Error("PUBLIC_CONFIG_MISSING");const w=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${t}`}});if(!w.ok)return {ok:false as const,status:401,error:"Session invalide."};const u=await w.json();if(!u?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(u.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user:u};}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const subjects=new Set(["logique","sgfp","psychopedagogie","opaj","culture_generale"]),types=new Set(["devoir","evaluation","examen_blanc","positionnement"]),clean=(v:unknown,n:number)=>String(v??"").trim().replace(/[\u0000-\u001f\u007f]/g,"").slice(0,n);
Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>25000)return reply(413,{ok:false,error:"Requête trop volumineuse."},h);let b:Record<string,unknown>;try{b=JSON.parse(raw||"{}");}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const title=clean(b.title,180),instructions=clean(b.instructions,12000),subject=clean(b.subject,40),formation=clean(b.formation,160),type=clean(b.assignment_type,40),id=clean(b.assignment_id,50),due=b.due_at?new Date(String(b.due_at)):null;if(title.length<3||instructions.length<3||!subjects.has(subject)||formation.length<2||!types.has(type)||(due&&!Number.isFinite(due.getTime()))||(id&&!UUID.test(id)))return reply(400,{ok:false,error:"Vérifiez le titre, les consignes, la matière, la formation et le type."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const row={title,instructions,subject,formation,assignment_type:type,due_at:due?due.toISOString():null,is_published:b.is_published===true,created_by:a.user.id};const r=await db(id?`homework_assignments?id=eq.${encodeURIComponent(id)}`:"homework_assignments",{method:id?"PATCH":"POST",headers:{Prefer:"return=representation"},body:JSON.stringify(row)});if(!r.ok)throw new Error("HOMEWORK_SAVE_FAILED");const rows=await r.json();if(!rows.length)return reply(404,{ok:false,error:"Devoir introuvable."},h);await db("admin_audit_log",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({table_name:"homework_assignments",record_id:rows[0].id,action:id?"updated":"created",actor_user_id:a.user.id,new_data:{title,subject,formation,assignment_type:type,is_published:row.is_published}})});return reply(200,{ok:true,assignment:rows[0]},h);}catch(e){console.error("admin-upsert-homework",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Devoir non enregistré."},h);}});

```

---

## admin-return-homework (version 2; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(origin:string){if(!ORIGINS.has(origin))return null;return {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(status:number,body:Record<string,unknown>,headers:Record<string,string>){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...headers}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const headers=new Headers(init.headers);headers.set("apikey",SERVICE);headers.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))headers.set("Authorization","Bearer "+SERVICE);return fetch(BASE.replace(/\/$/,"")+"/rest/v1/"+path,{...init,headers});}
async function admin(req:Request){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC)throw new Error("PUBLIC_CONFIG_MISSING");const who=await fetch(BASE.replace(/\/$/,"")+"/auth/v1/user",{headers:{apikey:PUBLIC,Authorization:"Bearer "+token}});if(!who.ok)return {ok:false as const,status:401,error:"Session invalide."};const user=await who.json();if(!user?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const profile=await db("profiles?id=eq."+encodeURIComponent(user.id)+"&select=role&limit=1");if(!profile.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await profile.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user};}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async(req:Request)=>{
  const headers=cors(req.headers.get("origin")??"");
  if(!headers)return new Response("Origine non autorisée.",{status:403});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},headers);
  let body:Record<string,unknown>;
  try{body=await req.json();}catch{return reply(400,{ok:false,error:"Données invalides."},headers);}
  const id=String(body.submission_id??"");
  const feedback=String(body.feedback??"").trim().slice(0,5000);
  const gradeRaw=body.grade;
  const grade=gradeRaw===undefined||gradeRaw===null||gradeRaw===""?null:Number(gradeRaw);
  if(!UUID.test(id)||feedback.length<5)return reply(400,{ok:false,error:"Identifiant ou retour pédagogique invalide."},headers);
  if(grade!==null&&(!Number.isFinite(grade)||grade<0||grade>20))return reply(400,{ok:false,error:"La note doit être comprise entre 0 et 20."},headers);
  try{
    const auth=await admin(req);
    if(!auth.ok)return reply(auth.status,{ok:false,error:auth.error},headers);
    const patch:Record<string,unknown>={feedback,status:"returned",returned_at:new Date().toISOString()};
    if(grade!==null)patch.grade=grade;
    const updated=await db("homework_submissions?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(patch)});
    if(!updated.ok)throw new Error("HOMEWORK_RETURN_FAILED");
    const rows=await updated.json();
    if(!rows.length)return reply(404,{ok:false,error:"Remise introuvable."},headers);
    const audit=await db("admin_audit_log",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({table_name:"homework_submissions",record_id:id,action:"feedback_returned",actor_user_id:auth.user.id,new_data:{status:"returned",feedback,grade}})});
    if(!audit.ok)throw new Error("HOMEWORK_AUDIT_FAILED");
    return reply(200,{ok:true,message:"Retour pédagogique enregistré.",submission:rows[0]},headers);
  }catch(error){
    console.error("admin-return-homework",error instanceof Error?error.message:"UNKNOWN");
    return reply(503,{ok:false,error:"Retour pédagogique non enregistré."},headers);
  }
});
```

---

## admin-list-videos (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(o:string){if(!ORIGINS.has(o))return null;return {"Access-Control-Allow-Origin":o,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(s:number,b:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(b),{status:s,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const h=new Headers(init.headers);h.set("apikey",SERVICE);h.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))h.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers:h});}
async function admin(req:Request){const t=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!t)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC)throw new Error("PUBLIC_CONFIG_MISSING");const w=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${t}`}});if(!w.ok)return {ok:false as const,status:401,error:"Session invalide."};const u=await w.json();if(!u?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(u.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user:u};}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="GET")return reply(405,{ok:false,error:"Méthode non autorisée."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const r=await db("video_library?select=*&order=position.asc,created_at.desc&limit=300");if(!r.ok)throw new Error("VIDEO_LIST_FAILED");return reply(200,{ok:true,videos:await r.json()},h);}catch(e){console.error("admin-list-videos",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Catalogue vidéo indisponible."},h);}});

```

---

## admin-upsert-video (version 1; verify_jwt=false)

### index.ts

```ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const BASE=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SECRET_KEY")??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",PUBLIC=Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??Deno.env.get("SUPABASE_ANON_KEY")??"";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io"]);
function cors(o:string){if(!ORIGINS.has(o))return null;return {"Access-Control-Allow-Origin":o,"Access-Control-Allow-Headers":"Content-Type, Authorization, apikey","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};}
function reply(s:number,b:Record<string,unknown>,h:Record<string,string>){return new Response(JSON.stringify(b),{status:s,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...h}});}
async function db(path:string,init:RequestInit={}){if(!BASE.startsWith("https://")||!SERVICE)throw new Error("SERVER_CONFIG_MISSING");const h=new Headers(init.headers);h.set("apikey",SERVICE);h.set("Content-Type","application/json");if(!SERVICE.startsWith("sb_secret_"))h.set("Authorization",`Bearer ${SERVICE}`);return fetch(`${BASE.replace(/\/$/,"")}/rest/v1/${path}`,{...init,headers:h});}
async function admin(req:Request){const t=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!t)return {ok:false as const,status:401,error:"Session administrateur requise."};if(!PUBLIC)throw new Error("PUBLIC_CONFIG_MISSING");const w=await fetch(`${BASE.replace(/\/$/,"")}/auth/v1/user`,{headers:{apikey:PUBLIC,Authorization:`Bearer ${t}`}});if(!w.ok)return {ok:false as const,status:401,error:"Session invalide."};const u=await w.json();if(!u?.id)return {ok:false as const,status:401,error:"Utilisateur non authentifié."};const p=await db(`profiles?id=eq.${encodeURIComponent(u.id)}&select=role&limit=1`);if(!p.ok)throw new Error("ADMIN_ROLE_LOOKUP_FAILED");if((await p.json())[0]?.role!=="admin")return {ok:false as const,status:403,error:"Droits administrateur requis."};return {ok:true as const,user:u};}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const subjects=new Set(["logique","sgfp","psychopedagogie","opaj","culture_generale"]),types=new Set(["cours","correction","methodologie","evaluation","rattrapage"]),providers=new Set(["unconfigured","self_hosted","youtube_unlisted","vimeo","other"]),clean=(v:unknown,n:number)=>String(v??"").trim().replace(/[\u0000-\u001f\u007f]/g,"").slice(0,n);
Deno.serve(async(req:Request)=>{const h=cors(req.headers.get("origin")??"");if(!h)return new Response("Origine non autorisée.",{status:403});if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(req.method!=="POST")return reply(405,{ok:false,error:"Méthode non autorisée."},h);let b:Record<string,unknown>;try{b=await req.json();}catch{return reply(400,{ok:false,error:"Données invalides."},h);}const title=clean(b.title,180),description=clean(b.description,3000),subject=clean(b.subject,40),formation=clean(b.formation,160),type=clean(b.content_type,40),provider=clean(b.provider,40),url=clean(b.playback_url,2000),access=clean(b.access_level,20),position=Number(b.position??0),id=clean(b.video_id,50),published=b.is_published===true;if(title.length<3||!subjects.has(subject)||!types.has(type)||!providers.has(provider)||!["free","partial","full"].includes(access)||!Number.isInteger(position)||position<0||(id&&!UUID.test(id)))return reply(400,{ok:false,error:"Vérifiez le titre, la matière, le type, le fournisseur, le niveau d’accès et l’ordre."},h);if(url&&!/^https:\/\//i.test(url))return reply(400,{ok:false,error:"L’URL de lecture doit utiliser HTTPS."},h);if(published&&(provider==="unconfigured"||!url))return reply(400,{ok:false,error:"La vidéo ne peut pas être publiée avant le choix du fournisseur et de l’URL HTTPS."},h);if(["partial","full"].includes(access)&&!formation)return reply(400,{ok:false,error:"Une formation doit être renseignée pour une vidéo protégée."},h);try{const a=await admin(req);if(!a.ok)return reply(a.status,{ok:false,error:a.error},h);const row={title,description:description||null,subject,formation:formation||null,content_type:type,provider,playback_url:url||null,access_level:access,is_published:published,position,created_by:a.user.id,updated_at:new Date().toISOString()};const r=await db(id?`video_library?id=eq.${encodeURIComponent(id)}`:"video_library",{method:id?"PATCH":"POST",headers:{Prefer:"return=representation"},body:JSON.stringify(row)});if(!r.ok)throw new Error("VIDEO_SAVE_FAILED");const rows=await r.json();if(!rows.length)return reply(404,{ok:false,error:"Vidéo introuvable."},h);await db("admin_audit_log",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({table_name:"video_library",record_id:rows[0].id,action:id?"updated":"created",actor_user_id:a.user.id,new_data:{title,subject,formation,provider,access_level:access,is_published:published}})});return reply(200,{ok:true,video:rows[0]},h);}catch(e){console.error("admin-upsert-video",e instanceof Error?e.message:"UNKNOWN");return reply(503,{ok:false,error:"Enregistrement vidéo impossible."},h);}});

```