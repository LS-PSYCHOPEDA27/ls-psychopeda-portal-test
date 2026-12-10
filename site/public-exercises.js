(() => {
  const list = document.getElementById('dailyExerciseList');
  if (!list) return;
  const $ = id => document.getElementById(id);
  const status = (id, message) => { const el=$(id); if(el) el.textContent=message; };
  const config = window.LS_PSYCHOPEDA_CANDIDATE_CONFIG || {};
  const testAllowed = config.environment === 'test' && config.projectRef === 'efwkgksgpcwjcjbzwtia';
  const productionAllowed = config.environment === 'production' && config.allowProduction === true && config.projectRef === 'gsjuduwnqnrpaxrekiwc';
  let client = null, accessToken = null, attemptsRemaining = null;
  if ((testAllowed || productionAllowed) && config.supabaseUrl && config.publishableKey && window.supabase?.createClient) {
    try {
      client = window.supabase.createClient(config.supabaseUrl, config.publishableKey, {
        auth: { persistSession:true, autoRefreshToken:true, detectSessionInUrl:true,
          storageKey:testAllowed ? 'lspsychopeda-exercise-auth-test-v2' : 'lspsychopeda-exercise-auth-production-v2' }
      });
    } catch { client = null; }
  }
  const node = (tag, cls, text) => { const el=document.createElement(tag); if(cls)el.className=cls; if(text!==undefined)el.textContent=String(text); return el; };
  function updateSubmitButtons() {
    list.querySelectorAll('[data-exercise-submit]').forEach(button => { button.disabled = !accessToken || attemptsRemaining === 0; });
  }
  async function refreshQuota() {
    if (!accessToken) return;
    const r = await fetch('/.netlify/functions/daily-exercise-quota', { headers:{ Authorization:'Bearer '+accessToken } });
    const data = await r.json().catch(()=>({}));
    if (r.ok && data.ok) {
      attemptsRemaining = data.attempts_remaining;
      status('exerciseQuotaStatus', 'Essais gratuits restants : '+attemptsRemaining+' sur 2 (toutes matières confondues).');
      updateSubmitButtons();
    } else status('exerciseQuotaStatus', data.error || 'Compteur indisponible.');
  }
  async function loadExercises() {
    try {
      const r = await fetch('/.netlify/functions/daily-exercise-list', { headers:{ Authorization:'Bearer '+accessToken } });
      const data = await r.json().catch(()=>({}));
      if (!r.ok || !data.ok) throw new Error(data.error || 'Exercices indisponibles.');
      list.replaceChildren();
      if (!data.exercises?.length) { list.append(node('p','note','Aucun exercice n’a encore été publié pour aujourd’hui.')); return; }
      for (const exercise of data.exercises) {
        const card=node('article','card');
        card.append(node('p','eyebrow',({logique:'LOGIQUE',sgfp:'STATUT GÉNÉRAL DE LA FONCTION PUBLIQUE',psychopedagogie:'PSYCHOPÉDAGOGIE'})[exercise.subject]||exercise.subject));
        card.append(node('h3','',exercise.title)); card.append(node('p','',exercise.question));
        const form=node('form','exercise-answer-form'), fieldset=node('fieldset','');
        fieldset.append(node('legend','','Choisissez une réponse'));
        exercise.options.forEach((option,index)=>{
          const label=node('label','exercise-option'), radio=document.createElement('input');
          radio.type='radio'; radio.name='answer-'+exercise.id; radio.value=String(index); radio.required=true;
          label.append(radio,node('span','',option)); fieldset.append(label);
        });
        form.append(fieldset);
        const submit=node('button','btn','Valider ma réponse'); submit.type='submit'; submit.dataset.exerciseSubmit='true'; form.append(submit);
        const result=node('p','note'); result.setAttribute('aria-live','polite'); form.append(result);
        form.addEventListener('submit',async event=>{
          event.preventDefault();
          if(!accessToken){result.textContent='Connectez-vous par e-mail pour répondre.';return;}
          const selected=form.querySelector('input:checked'); if(!selected)return;
          submit.disabled=true;
          try {
            const response=await fetch('/.netlify/functions/daily-exercise-submit',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},body:JSON.stringify({exercise_id:exercise.id,selected_index:Number(selected.value),request_id:crypto.randomUUID()})});
            const outcome=await response.json().catch(()=>({}));
            if(response.status===429){attemptsRemaining=0;result.textContent=outcome.message||'Vos essais gratuits sont épuisés.';updateSubmitButtons();return;}
            if(!response.ok||!outcome.ok)throw new Error(outcome.error||'Réponse non enregistrée.');
            attemptsRemaining=outcome.attempts_remaining;
            result.textContent='Réponse enregistrée. Il vous reste '+attemptsRemaining+' essai(s). La correction sera disponible après le délai indiqué.';
            updateSubmitButtons();
            const correction=node('button','btn ghost','Consulter ma correction'); correction.type='button';
            correction.addEventListener('click',async()=>{
              const cr=await fetch('/.netlify/functions/daily-exercise-correction?exercise_id='+encodeURIComponent(exercise.id),{headers:{Authorization:'Bearer '+accessToken}});
              const c=await cr.json().catch(()=>({}));
              if(cr.status===423){result.textContent='Correction différée jusqu’au '+new Date(c.correction_available_at).toLocaleString('fr-FR')+'.';return;}
              if(!cr.ok||!c.ok){result.textContent=c.error||'Correction indisponible.';return;}
              result.textContent=(c.is_correct?'Bonne réponse.':'Réponse incorrecte.')+' Bonne réponse : '+c.correct_answer+'. '+c.explanation;
            });
            form.append(correction);
          } catch(error){result.textContent=error.message||'Erreur de transmission.';submit.disabled=false;}
        });
        card.append(form); list.append(card);
      }
      updateSubmitButtons();
    } catch(error) { list.replaceChildren(node('p','note',error.message||'Les exercices du jour sont indisponibles.')); }
  }
  async function openAuthenticatedSession(user) {
    if(!user?.id || !user.email_confirmed_at) throw new Error('Vérifiez votre adresse e-mail avant d’accéder aux exercices.');
    const profile=await client.from('profiles').select('role,access_mode').eq('id',user.id).maybeSingle();
    if(profile.error || !profile.data || !['candidate','admin'].includes(profile.data.role) || profile.data.access_mode!=='active') {
      throw new Error('Accès réservé aux comptes candidats actifs.');
    }
    accessToken=(await client.auth.getSession()).data.session?.access_token||null;
    if(!accessToken) throw new Error('Session expirée. Reconnectez-vous.');
    status('exerciseAuthStatus','Connexion confirmée. Bienvenue dans les exercices.');
    $('exercisePassword').value='';
    await Promise.all([refreshQuota(),loadExercises()]);
  }
  $('exerciseAuthForm').addEventListener('submit',async event=>{
    event.preventDefault();
    if(!client){status('exerciseAuthStatus','Connexion e-mail indisponible : configuration Supabase absente.');return;}
    const button=$('exerciseLoginButton');button.disabled=true;
    try{
      const email=$('exerciseEmail').value.trim().toLowerCase();
      const {data,error}=await client.auth.signInWithPassword({email,password:$('exercisePassword').value});
      if(error||!data?.user)throw error||new Error('Connexion refusée.');
      await openAuthenticatedSession(data.user);
    }catch(error){accessToken=null;list.replaceChildren(node('p','note','Espace verrouillé. Connectez-vous pour afficher les exercices.'));status('exerciseAuthStatus',error.message||'Connexion impossible.');}
    finally{button.disabled=false;}
  });
  async function refreshSession(){
    list.replaceChildren(node('p','note','Connectez-vous pour afficher les exercices.'));
    if(!client){$('exerciseLoginButton').disabled=true;status('exerciseAuthStatus','Connexion indisponible : environnement Supabase non configuré.');return;}
    const {data}=await client.auth.getSession();
    if(!data.session)return;
    const {data:userData}=await client.auth.getUser();
    if(userData?.user?.email_confirmed_at){
      try{await openAuthenticatedSession(userData.user);}
      catch(error){await client.auth.signOut();status('exerciseAuthStatus',error.message);}
    }
  }
  refreshSession();
})();
