(() => {
  const list=document.getElementById('dailyExerciseList');
  if(!list)return;
  const $=id=>document.getElementById(id);
  const status=(id,message)=>{$(id).textContent=message;};
  const config=window.LS_PSYCHOPEDA_CANDIDATE_CONFIG||{};
  const testAllowed=config.environment==='test'&&config.projectRef==='efwkgksgpcwjcjbzwtia';
  const productionAllowed=config.environment==='production'&&config.allowProduction===true&&config.projectRef==='gsjuduwnqnrpaxrekiwc';
  let client=null;let accessToken=null;let attemptsRemaining=null;
  if((testAllowed||productionAllowed)&&config.supabaseUrl&&config.publishableKey&&window.supabase?.createClient){
    try{client=window.supabase.createClient(config.supabaseUrl,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:testAllowed?'lspsychopeda-candidate-auth-test-v3':'lspsychopeda-candidate-auth-production-v1'}});}catch{client=null;}
  }
  const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=String(text);return el;};
  const supabaseBase=String(config.supabaseUrl||'').endsWith('/')?String(config.supabaseUrl).slice(0,-1):String(config.supabaseUrl||'');
  const edgeUrl=path=>`${supabaseBase}/functions/v1/${path}`;
  async function edge(path,options={}) {
    if(!config.supabaseUrl||!config.publishableKey)throw new Error('Configuration du portail indisponible.');
    const headers=new Headers(options.headers||{});
    headers.set('apikey',config.publishableKey);
    if(accessToken)headers.set('Authorization',`Bearer ${accessToken}`);
    if(options.body)headers.set('Content-Type','application/json');
    return fetch(edgeUrl(path),{...options,headers});
  }
  async function refreshSession(){
    if(!client){$('exerciseLoginButton').disabled=true;status('exerciseAuthStatus','Connexion indisponible : configuration Supabase absente.');return;}
    const {data,error}=await client.auth.getSession();
    if(error){status('exerciseAuthStatus','Impossible de vérifier la session.');return;}
    accessToken=data.session?.access_token||null;
    if(accessToken){
      const {data:userData}=await client.auth.getUser();
      if(!userData?.user?.email_confirmed_at){await client.auth.signOut();accessToken=null;status('exerciseAuthStatus','Vérifiez d’abord votre adresse e-mail avant d’accéder aux exercices.');return;}
      $('exerciseLoginForm').classList.add('hidden');$('exerciseLogoutButton').classList.remove('hidden');
      status('exerciseAuthStatus',`Connecté : ${userData.user.email}. Vous pouvez accéder aux exercices.`);
      await refreshQuota();
      await loadExercises();
    }else{
      $('exerciseLoginForm').classList.remove('hidden');$('exerciseLogoutButton').classList.add('hidden');
      status('exerciseAuthStatus','Connexion requise. Les exercices restent verrouillés.');
    }
    updateSubmitButtons();
  }
  async function refreshQuota(){
    if(!accessToken)return;
    const r=await edge('daily-exercise-quota');const data=await r.json().catch(()=>({}));
    if(r.ok&&data.ok){attemptsRemaining=data.attempts_remaining;status('exerciseQuotaStatus',`Essais gratuits restants : ${attemptsRemaining} sur 2 (toutes matières confondues).`);updateSubmitButtons();}
    else status('exerciseQuotaStatus',data.error||'Compteur indisponible.');
  }
  function updateSubmitButtons(){list.querySelectorAll('[data-exercise-submit]').forEach(button=>{button.disabled=!accessToken||attemptsRemaining===0;});}
  async function loadExercises(){
    if(!accessToken){list.replaceChildren(node('p','note','Connectez-vous avec votre adresse e-mail et votre mot de passe pour ouvrir les exercices.'));return;}
    try{
      const r=await edge('daily-exercise-list');const data=await r.json().catch(()=>({}));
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
        form.addEventListener('submit',async event=>{
          event.preventDefault();if(!accessToken){result.textContent='Connectez-vous avec votre adresse e-mail et votre mot de passe.';return;}
          const selected=form.querySelector('input:checked');if(!selected)return;submit.disabled=true;
          try{
            const response=await edge('daily-exercise-submit',{method:'POST',body:JSON.stringify({exercise_id:exercise.id,selected_index:Number(selected.value),request_id:crypto.randomUUID()})});
            const outcome=await response.json().catch(()=>({}));
            if(response.status===429){attemptsRemaining=0;result.textContent=outcome.message||'Vos essais gratuits sont épuisés.';updateSubmitButtons();return;}
            if(!response.ok||!outcome.ok)throw new Error(outcome.error||'Réponse non enregistrée.');
            attemptsRemaining=outcome.attempts_remaining;result.textContent=`Réponse enregistrée. Il vous reste ${attemptsRemaining} essai(s). La correction sera disponible après le délai indiqué.`;updateSubmitButtons();
            const correction=node('button','btn ghost','Consulter ma correction');correction.type='button';
            correction.addEventListener('click',async()=>{
              const cr=await edge(`daily-exercise-correction?exercise_id=${encodeURIComponent(exercise.id)}`);const c=await cr.json().catch(()=>({}));
              if(cr.status===423){result.textContent=`Correction différée jusqu’au ${new Date(c.correction_available_at).toLocaleString('fr-FR')}.`;return;}
              if(!cr.ok||!c.ok){result.textContent=c.error||'Correction indisponible.';return;}
              result.textContent=`${c.is_correct?'Bonne réponse.':'Réponse incorrecte.'} Bonne réponse : ${c.correct_answer}. ${c.explanation}`;
            });
            form.append(correction);
          }catch(error){result.textContent=error.message||'Erreur de transmission.';submit.disabled=false;}
        });
        card.append(form);list.append(card);
      }
      updateSubmitButtons();
    }catch(error){list.replaceChildren(node('p','note',error.message||'Les exercices du jour sont indisponibles.'));}
  }
  $('exerciseLoginForm').addEventListener('submit',async event=>{
    event.preventDefault();
    if(!client){status('exerciseAuthStatus','Connexion Supabase indisponible.');return;}
    const button=$('exerciseLoginButton');button.disabled=true;
    try{
      const email=$('exerciseEmail').value.trim().toLowerCase();
      const {data,error}=await client.auth.signInWithPassword({email,password:$('exercisePassword').value});
      if(error||!data?.user)throw error||new Error('Connexion refusée.');
      if(!data.user.email_confirmed_at){await client.auth.signOut();throw new Error('Votre adresse e-mail doit être vérifiée avant l’accès.');}
      $('exercisePassword').value='';await refreshSession();
    }catch(error){status('exerciseAuthStatus',error.message||'Connexion impossible. Vérifiez vos identifiants.');}
    finally{button.disabled=false;}
  });
  $('exerciseLogoutButton').addEventListener('click',async()=>{
    if(client)await client.auth.signOut();accessToken=null;attemptsRemaining=null;
    $('exerciseLoginForm').classList.remove('hidden');$('exerciseLogoutButton').classList.add('hidden');
    status('exerciseAuthStatus','Vous êtes déconnecté. Les exercices sont verrouillés.');updateSubmitButtons();
  });
  refreshSession();
})();
