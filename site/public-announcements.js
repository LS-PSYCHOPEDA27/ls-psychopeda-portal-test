(() => {
 const box=document.getElementById('publicAnnouncementsList'),ticker=document.getElementById('publicAnnouncementsTicker'),lead=document.getElementById('newsroomLead'),count=document.getElementById('publicAnnouncementsCount');if(!box)return;
 const config=window.LS_PSYCHOPEDA_CANDIDATE_CONFIG||{};
 const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e;};
 const dateLabel=value=>{const d=new Date(value);return Number.isNaN(d.getTime())?'Date à confirmer':new Intl.DateTimeFormat('fr-FR',{dateStyle:'long'}).format(d);};
 fetch(`${config.supabaseUrl}/functions/v1/public-list-announcements`,{headers:{Accept:'application/json',apikey:config.publishableKey}}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw new Error(d.error||'Fil d’information indisponible.');return d;}).then(d=>{
 const items=Array.isArray(d.announcements)?d.announcements:[];box.replaceChildren();if(count)count.textContent=items.length+' publication'+(items.length>1?'s':'');
 if(!items.length){box.append(make('p','note','La rédaction prépare ses premières publications. Revenez bientôt pour les nouvelles de la Direction.'));if(ticker)ticker.textContent='Aucun flash publié pour le moment.';return;}
 if(ticker)ticker.textContent=items.slice(0,3).map(x=>x.title).join('  •  ');
 if(lead)lead.replaceChildren(make('span','newsroom-kicker','À LA UNE'),make('h3','',items[0].title),make('p','',items[0].body),make('small','',dateLabel(items[0].publish_at)));
 for(const item of items){const card=make('article','newsroom-item');card.append(make('h4','',item.title),make('p','',item.body),make('small','',dateLabel(item.publish_at)));box.append(card);}
 }).catch(()=>{box.replaceChildren(make('p','note','Le fil d’information est temporairement indisponible. La rédaction rétablit la liaison avec la Direction.'));if(ticker)ticker.textContent='Liaison éditoriale en cours de rétablissement.';if(count)count.textContent='Fil temporairement indisponible';});
})();