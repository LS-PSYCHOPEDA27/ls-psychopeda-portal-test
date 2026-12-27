import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const ORIGINS=new Set(["https://ls-psychopeda27.github.io","http://localhost:4173","http://127.0.0.1:4173"]);
Deno.serve((req:Request)=>{
 const origin=req.headers.get("origin")??"";
 if(!ORIGINS.has(origin))return new Response("Origine non autorisée.",{status:403});
 const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, apikey, Authorization","Vary":"Origin"};
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 return new Response(JSON.stringify({ok:false,error:"L’authentification par téléphone et SMS est désactivée. Utilisez votre adresse e-mail et votre mot de passe."}),{status:410,headers});
});