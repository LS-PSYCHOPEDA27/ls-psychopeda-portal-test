(() => {
  const list=document.getElementById('dailyExerciseList');
  if(!list)return;
  const $=id=>document.getElementById(id);
  const status=(id,message)=>{$(id).textContent=message;};
  const config=window.LS_PSYCHOPEDA_CANDIDATE_CONFIG||{};
  const testAllowed=config.environment==='test'&&config.projectRef==='efwkgksgpcwjcjbzwtia';
  const productionAllowed=config.environment==='production'&&config.allowProduction===true&&config.projectRef==='gsjuduwnqnrpaxrekiwc';
  let client=null;let accessToken=null;let attemptsRemaining=null;let pendingPhone='';
  if((testAllowed||productionAllowed)&&config.supabaseUrl&&config.publishableKey&&window.supabase?.createClient){
    try{client=window.supabase.createClient(config.supabaseUrl,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:testAllowed?'lspsychopeda-exercise-auth-test-v1':'lspsychopeda-exercise-auth-production-v1'}});}catch{client=null;}
  }
  const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=String(text);return el;};
  const normalizePhone=value=>{const d=String(value||'').replace(/\D/g,'');return d.startsWith('225')?`+${d}`:`+225${d}`;};
  async function refreshSession(){
    if(!client){$('exerciseOtpRequestButton').disabled=true;status('exerciseAuthStatus','Connexion SMS non configurée. Aucun exercice ne peut consommer un essai sans vérification.');return;}
    const {data}=await client.auth.getSession();accessToken=data.session?.access_token||null;
    if(accessToken){await refreshQuota();status('exerciseAuthStatus','Numéro vérifié. Vous pouvez répondre aux exercices.');}
  }
  async function refreshQuota(){
    if(!accessToken)return;
    const r=await fetch(`${config.supabaseUrl}/functions/v1/daily-exercise-quota`,{headers:{apikey:config.publishableKey,Authorization:`Bearer ${accessToken}`}});const data=await r.json().catch(()=>({}));
    if(r.ok&&data.ok){attemptsRemaining=data.attempts_remaining;status('exerciseQuotaStatus',`Essais gratuits restants : ${attemptsRemaining} sur 2 (toutes matières confondues).`);updateSubmitButtons();}
    else status('exerciseQuotaStatus',data.error||'Compteur indisponible.');
  }
  function updateSubmitButtons(){list.querySelectorAll('[data-exercise-submit]').forEach(button=>{button.disabled=!accessToken||attemptsRemaining===0;});}
  async function loadExercises(){
    try{
      const r=await fetch(`${config.supabaseUrl}/functions/v1/daily-exercise-list`,{headers:{apikey:config.publishableKey}});const data=await r.json().catch(()=>({}));
      if(!r.ok||!data.ok)throw new Error(data.error||'Exercices indisponibles.');
      list.replaceChildren();
      if(!data.exercises?.length){list.append(node('p','note','Aucun exercice n’a encore été publié pour aujourd’hui. Les contenus sont en préparation pédagogique.'));return;}
      for(const exercise of data.exercises){
        const card=node('article','card');card.append(node('p','eyebrow',({logique:'LOGIQUE',sgfp:'STATUT GÉNÉRAL DE LA FONCTION PUBLIQUE',psychopedagogie:'PSYCHOPÉDAGOGIE'})[exercise.subject]||exercise.subject));
        card.append(node('h3','',exercise.title));card.append(node('p','',exercise.question));
        const form=node('form','exercise-answer-form');const fieldset=node('fieldset','');fieldset.append(node('legend','', 'Choisissez une réponse'));
        exercise.options.forEach((option,index)=>{const label=node('label','exercise-option');const radio=document.createElement('input');radio.type='radio';radio.name=`answer-${exercise.id}`;radio.value=String(index);radio.required=true;label.append(radio,node('span','',option));fieldset.append(label);});
        form.append(fieldset);const submit=node('button','btn','Valider ma réponse');submit.type='submit';submit.dataset.exerciseSubmit='true';form.append(submit);
        const result=node('p','note');result.setAttribute('aria-live','polite');form.append(result);
        form.addEventListener('submit',async event=>{event.preventDefault();if(!accessToken){result.textContent='Vérifiez d’abord votre numéro par SMS.';return;}const selected=form.querySelector('input:checked');if(!selected)return;submit.disabled=true;try{const response=await fetch(`${config.supabaseUrl}/functions/v1/daily-exercise-submit`,{method:'POST',headers:{'Content-Type':'application/json',apikey:config.publishableKey,Authorization:`Bearer ${accessToken}`},body:JSON.stringify({exercise_id:exercise.id,selected_index:Number(selected.value),request_id:crypto.randomUUID()})});const outcome=await response.json().catch(()=>({}));if(response.status===429){attemptsRemaining=0;result.textContent=outcome.message||'Vos essais gratuits sont épuisés.';updateSubmitButtons();return;}if(!response.ok||!outcome.ok)throw new Error(outcome.error||'Réponse non enregistrée.');attemptsRemaining=outcome.attempts_remaining;result.textContent=`Réponse enregistrée. Il vous reste ${attemptsRemaining} essai(s). La correction sera disponible après le délai indiqué.`;updateSubmitButtons();const correction=node('button','btn ghost','Consulter ma correction');correction.type='button';correction.addEventListener('click',async()=>{const cr=await fetch(`${config.supabaseUrl}/functions/v1/daily-exercise-correction?exercise_id=${encodeURIComponent(exercise.id)}`,{headers:{apikey:config.publishableKey,Authorization:`Bearer ${accessToken}`}});const c=await cr.json().catch(()=>({}));if(cr.status===423){result.textContent=`Correction différée jusqu’au ${new Date(c.correction_available_at).toLocaleString('fr-FR')}.`;return;}if(!cr.ok||!c.ok){result.textContent=c.error||'Correction indisponible.';return;}result.textContent=`${c.is_correct?'Bonne réponse.':'Réponse incorrecte.'} Bonne réponse : ${c.correct_answer}. ${c.explanation}`;});form.append(correction);}catch(error){result.textContent=error.message||'Erreur de transmission.';submit.disabled=false;}});
        card.append(form);list.append(card);
      }
      updateSubmitButtons();
    }catch(error){list.replaceChildren(node('p','note',error.message||'Les exercices du jour sont indisponibles.'));}
  }
  $('exerciseOtpRequestForm').addEventListener('submit',async event=>{
    event.preventDefault();if(!client){status('exerciseAuthStatus','Connexion Supabase indisponible.');return;}const phone=normalizePhone($('exerciseVisitorPhone').value);const button=$('exerciseOtpRequestButton');button.disabled=true;
    try{const r=await fetch(`${config.supabaseUrl}/functions/v1/daily-exercise-request-otp`,{method:'POST',headers:{'Content-Type':'application/json',apikey:config.publishableKey},body:JSON.stringify({phone})});const data=await r.json().catch(()=>({}));if(!r.ok||!data.ok)throw new Error(data.error||'Préparation OTP impossible.');pendingPhone=data.phone;const {error}=await client.auth.signInWithOtp({phone:pendingPhone,options:{shouldCreateUser:false}});if(error)throw error;$('exerciseOtpVerifyForm').classList.remove('hidden');status('exerciseAuthStatus',`Code SMS envoyé au ${pendingPhone}.`);}catch(error){status('exerciseAuthStatus',error.message||'Envoi du code SMS impossible.');}finally{button.disabled=false;}
  });
  $('exerciseOtpVerifyForm').addEventListener('submit',async event=>{
    event.preventDefault();if(!client||!pendingPhone)return;const token=$('exerciseVisitorOtp').value.trim();if(!/^\d{6}$/.test(token)){status('exerciseAuthStatus','Code SMS à 6 chiffres requis.');return;}const button=$('exerciseOtpVerifyButton');button.disabled=true;
    try{const {data,error}=await client.auth.verifyOtp({phone:pendingPhone,token,type:'sms'});if(error||!data.session?.access_token)throw error||new Error('Vérification non confirmée.');accessToken=data.session.access_token;status('exerciseAuthStatus','Numéro vérifié. Bonne préparation !');await refreshQuota();updateSubmitButtons();}catch(error){status('exerciseAuthStatus','Code incorrect, expiré ou service SMS indisponible.');}finally{button.disabled=false;}
  });
  loadExercises();refreshSession();
})();
