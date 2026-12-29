(() => {
 const box=document.getElementById('publicAnnouncementsList');
 const ticker=document.getElementById('publicAnnouncementsTicker');
 const lead=document.getElementById('newsroomLead');
 const count=document.getElementById('publicAnnouncementsCount');
 if(!box)return;
 const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e;};
 const dateLabel=value=>{const d=new Date(value+'T12:00:00');return Number.isNaN(d.getTime())?'15 décembre 2026':new Intl.DateTimeFormat('fr-FR',{dateStyle:'long'}).format(d);};
 const editorial=[
  {title:'Les inscriptions LS-PSYCHOPEDA sont ouvertes dès maintenant',body:'Les inscriptions à la session de préparation 2027 sont ouvertes dès maintenant. Les candidats peuvent consulter les parcours, les tarifs et les modalités de demande sur le portail officiel. La demande en ligne ne vaut ni paiement confirmé ni validation définitive du dossier.',publish_at:'2026-12-15',subject:'Communication LS-PSYCHOPEDA'},
  {title:'Session de préparation 2027 : des parcours adaptés aux concours',body:'LS-PSYCHOPEDA propose des axes de préparation en Logique, Statut général de la Fonction publique, Psychopédagogie, Culture générale et OPAJ, avec des orientations pour les candidats CAFOP, INFAS, concours directs et concours professionnels. Les avis et calendriers officiels des concours restent à consulter auprès des administrations organisatrices.',publish_at:'2026-12-15',subject:'Information pédagogique LS-PSYCHOPEDA'},
  {title:'Espace candidat : entraînement et suivi des essais gratuits',body:'Le portail permet aux candidats de créer un compte avec leur adresse e-mail et de retrouver leur espace de travail. Pour les exercices quotidiens évalués, deux essais gratuits sont prévus au total, toutes matières confondues ; le compteur et les corrections différées sont gérés côté serveur.',publish_at:'2026-12-15',subject:'Information pratique LS-PSYCHOPEDA'}
 ];
 const render=items=>{
  items=items.map(item=>{const title=String(item.title||'');const body=String(item.body||'');if(/inscription/i.test(title+' '+body)&&(/21\\s+décembre\\s+2026|date\\s+à\\s+confirmer|ouverture annoncée/i.test(title+' '+body))){return {...item,title:'Les inscriptions LS-PSYCHOPEDA 2027 sont ouvertes dès maintenant',body:'Les inscriptions à la session de préparation 2027 sont ouvertes dès maintenant. Consultez les parcours, les tarifs et les modalités de demande sur le portail officiel. La demande en ligne ne vaut ni paiement confirmé ni validation définitive du dossier.'};}return item;});
  box.replaceChildren();
  if(count)count.textContent=items.length+' publication'+(items.length>1?'s':'');
  if(ticker)ticker.textContent=items.slice(0,3).map(x=>x.title).join('  •  ');
  if(lead&&items.length)lead.replaceChildren(make('span','newsroom-kicker','À LA UNE · '+(items[0].subject||'LS-PSYCHOPEDA')),make('h3','',items[0].title),make('p','',items[0].body),make('small','',dateLabel(items[0].publish_at)));
  for(const item of items){const card=make('article','newsroom-item');card.append(make('h4','',item.title),make('p','',item.body),make('small','',dateLabel(item.publish_at)));box.append(card);}
 };
 const config=window.LS_PSYCHOPEDA_CANDIDATE_CONFIG||{};
 if(!config.supabaseUrl||!config.publishableKey){render(editorial);return;}
 fetch(`${config.supabaseUrl}/functions/v1/public-list-announcements`,{headers:{Accept:'application/json',apikey:config.publishableKey}})
  .then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw new Error(d.error||'Fil d’information indisponible.');return d;})
  .then(d=>render(Array.isArray(d.announcements)&&d.announcements.length?d.announcements:editorial))
  .catch(()=>render(editorial));
})();