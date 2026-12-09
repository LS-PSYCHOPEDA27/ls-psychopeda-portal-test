(() => {
  const box=document.getElementById('publicAnnouncementsList');
  if(!box)return;
  const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e;};
  fetch('/.netlify/functions/public-list-announcements')
    .then(async response=>{const data=await response.json().catch(()=>({}));if(!response.ok||!data.ok)throw new Error(data.error||'Annonces indisponibles.');return data;})
    .then(data=>{
      box.replaceChildren();
      if(!data.announcements?.length){box.append(make('p','note','Aucune nouvelle annonce publique pour le moment.'));return;}
      for(const item of data.announcements){const card=make('article','card');card.append(make('h3','',item.title));card.append(make('p','',item.body));card.append(make('small','note',new Intl.DateTimeFormat('fr-FR').format(new Date(item.publish_at))));box.append(card);}
    })
    .catch(error=>{box.replaceChildren(make('p','note',error.message||'Informations indisponibles.'));});
})();
