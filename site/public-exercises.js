(() => {
  const list=document.getElementById('dailyExerciseList');if(!list)return;
  const $=id=>document.getElementById(id),status=(id,message)=>{const el=$(id);if(el)el.textContent=message;};
  const config=window.LS_PSYCHOPEDA_CANDIDATE_CONFIG||{};
  const testAllowed=config.environment==='test'&&config.projectRef==='efwkgksgpcwjcjbzwtia';
  const productionAllowed=config.environment==='production'&&config.allowProduction===true&&config.projectRef==='gsjuduwnqnrpaxrekiwc';
  let client=null,accessToken=null,attemptsRemaining=null;
  if((testAllowed||productionAllowed)&&config.supabaseUrl&&config.publishableKey&&window.supabase?.createClient){
    try{client=window.supabase.createClient(config.supabaseUrl,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:testAllowed?'lspsychopeda-candidate-auth-test-v3':'lspsychopeda-candidate-auth-production-v1'}});}catch{client=null;}
  }
  const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=String(text);return el;};
  const edge=name=>`${config.supabaseUrl}/functions/v1/${name}`;
  async function refreshSession(){
    if(!client){status('exerciseAuthStatus','Le service de connexion est indisponible.');list.replaceChildren(node('p','note','Connexion requise pour consulter les exercices.'));return;}
    const {data,error}=await client.auth.getSession();
    if(error){status('exerciseAuthStatus','Impossible de vérifier votre session. Reconnectez-vous.');return;}
    accessToken=data.session?.access_token||null;
    if(accessToken){
      status('exerciseAuthStatus','Session détectée. Vérification de vos droits d’accès…');
      await refreshQuota();
      await loadExercises();
    }else{
      status('exerciseAuthStatus','Connectez-vous avec votre adresse e-mail confirmée dans votre espace candidat.');
      status('exerciseQuotaStatus','Connexion requise pour consulter vos deux essais gratuits.');
      list.replaceChildren(node('p','note','Connectez-vous à votre espace candidat pour afficher les exercices et utiliser vos deux essais gratuits.'));
    }
    updateSubmitButtons();
  }
  async function refreshQuota(){
    if(!accessToken)return;
    const r=await fetch(edge('daily-exercise-quota'),{headers:{apikey:config.publishableKey,Authorization:`Bearer ${accessToken}`}}),data=await r.json().catch(()=>({}));
    if(r.ok&&data.ok){attemptsRemaining=data.attempts_remaining;status('exerciseQuotaStatus',`Essais gratuits restants : ${attemptsRemaining} sur 2 (toutes matières confondues).`);updateSubmitButtons();}
    else{attemptsRemaining=null;status('exerciseQuotaStatus',data.error||'Compteur indisponible.');}
  }
  function updateSubmitButtons(){list.querySelectorAll('[data-exercise-submit]').forEach(button=>{button.disabled=!accessToken||attemptsRemaining===null||attemptsRemaining===0;});}
  async function loadExercises(){
    try{
      if(!accessToken){list.replaceChildren(node('p','note','Connectez-vous à votre espace candidat pour afficher les exercices.'));return;}
      const r=await fetch(edge('daily-exercise-list'),{headers:{apikey:config.publishableKey,Authorization:`Bearer ${accessToken}`}}),data=await r.json().catch(()=>({}));
      if(!r.ok||!data.ok)throw new Error(data.error||'Exercices indisponibles.');
      list.replaceChildren();
      if(!data.exercises?.length){list.append(node('p','note','Aucun exercice n’a encore été publié pour aujourd’hui.'));return;}
      for(const exercise of data.exercises){
        const card=node('article','card');card.append(node('p','eyebrow',({logique:'LOGIQUE',sgfp:'STATUT GÉNÉRAL DE LA FONCTION PUBLIQUE',psychopedagogie:'PSYCHOPÉDAGOGIE'})[exercise.subject]||exercise.subject),node('h3','',exercise.title),node('p','',exercise.question));
        const form=node('form','exercise-answer-form'),fieldset=node('fieldset','');fieldset.append(node('legend','','Choisissez une réponse'));
        exercise.options.forEach((option,index)=>{const label=node('label','exercise-option'),radio=document.createElement('input');radio.type='radio';radio.name=`answer-${exercise.id}`;radio.value=String(index);radio.required=true;label.append(radio,node('span','',option));fieldset.append(label);});
        form.append(fieldset);const submit=node('button','btn','Valider ma réponse');submit.type='submit';submit.dataset.exerciseSubmit='true';form.append(submit);
        const result=node('p','note');result.setAttribute('aria-live','polite');form.append(result);
        form.addEventListener('submit',async event=>{
          event.preventDefault();if(!accessToken){result.textContent='Connectez-vous à votre espace candidat avec votre e-mail.';return;}
          const selected=form.querySelector('input:checked');if(!selected)return;submit.disabled=true;
          try{
            const response=await fetch(edge('daily-exercise-submit'),{method:'POST',headers:{'Content-Type':'application/json',apikey:config.publishableKey,Authorization:`Bearer ${accessToken}`},body:JSON.stringify({exercise_id:exercise.id,selected_index:Number(selected.value),request_id:crypto.randomUUID()})}),outcome=await response.json().catch(()=>({}));
            if(response.status===429){attemptsRemaining=0;result.textContent=outcome.message||'Vos deux essais gratuits sont épuisés.';updateSubmitButtons();return;}
            if(!response.ok||!outcome.ok)throw new Error(outcome.error||'Réponse non enregistrée.');
            attemptsRemaining=outcome.attempts_remaining;result.textContent=`Réponse enregistrée. Il vous reste ${attemptsRemaining} essai(s). La correction sera accessible après le délai indiqué.`;updateSubmitButtons();
            const correction=node('button','btn ghost','Consulter ma correction');correction.type='button';
            correction.addEventListener('click',async()=>{
              const cr=await fetch(`${edge('daily-exercise-correction')}?exercise_id=${encodeURIComponent(exercise.id)}`,{headers:{apikey:config.publishableKey,Authorization:`Bearer ${accessToken}`}}),c=await cr.json().catch(()=>({}));
              if(cr.status===423){result.textContent=`Correction différée jusqu’au ${new Date(c.correction_available_at).toLocaleString('fr-FR')}.`;return;}
              if(!cr.ok||!c.ok){result.textContent=c.error||'Correction indisponible.';return;}
              result.textContent=`${c.is_correct?'Bonne réponse.':'Réponse incorrecte.'} Bonne réponse : ${c.correct_answer}. ${c.explanation}`;
            });form.append(correction);
          }catch(error){result.textContent=error.message||'Erreur de transmission.';submit.disabled=false;}
        });
        card.append(form);list.append(card);
      }
      updateSubmitButtons();
    }catch(error){list.replaceChildren(node('p','note',error.message||'Les exercices du jour sont indisponibles.'));}
  }
  if(client)client.auth.onAuthStateChange(async (_event,session)=>{
    accessToken=session?.access_token||null;
    if(accessToken){await refreshQuota();await loadExercises();}
    else{
      attemptsRemaining=null;
      status('exerciseQuotaStatus','Connexion requise pour consulter vos essais gratuits.');
      status('exerciseAuthStatus','Connectez-vous avec votre adresse e-mail confirmée dans votre espace candidat.');
      list.replaceChildren(node('p','note','Connectez-vous à votre espace candidat pour afficher les exercices et utiliser vos deux essais gratuits.'));
      updateSubmitButtons();
    }
  });
  refreshSession();
})();
