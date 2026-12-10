(() => {
  const form = document.getElementById('publicServiceRequestForm');
  if (!form) return;
  const $ = id => document.getElementById(id);
  const status = $('publicRequestStatus');
  const button = $('publicRequestSubmit');
  const targetExam = $('publicTargetExam');
  const leadSelect=$('publicLeadSource');
  const leadDetailWrap=$('publicLeadSourceDetailWrap');
  leadSelect.addEventListener('change',()=>{leadDetailWrap.classList.toggle('hidden',leadSelect.value!=='AUTRE');});
  document.querySelectorAll('[data-select-service]').forEach(link=>{
    link.addEventListener('click',()=>{
      const service=link.getAttribute('data-select-service');
      const selector=$('publicServiceType');
      if(selector&&Array.from(selector.options).some(option=>option.value===service)){
        selector.value=service;
        selector.dispatchEvent(new Event('change',{bubbles:true}));
      }
    });
  });
  $('publicServiceType').addEventListener('change',()=>{ targetExam.required=$('publicServiceType').value==='registration'; });
  targetExam.required=$('publicServiceType').value==='registration';
  form.addEventListener('submit', async event => {
    event.preventDefault();
    status.textContent = '';
    const payload = {
      service_type: $('publicServiceType').value,
      full_name: $('publicFullName').value,
      phone: $('publicPhone').value,
      email: $('publicEmail').value.trim().toLowerCase(),
      pathway: $('publicPathway').value,
      target_exam: $('publicTargetExam').value,
      diploma: $('publicDiploma').value,
      priority: $('publicPriority').value,
      message: $('publicMessage').value,
      consent_contact: $('publicConsent').checked,
      lead_source: $('publicLeadSource').value,
      lead_source_detail: $('publicLeadSourceDetail').value,
      utm_source: new URLSearchParams(location.search).get('utm_source') || '',
      utm_medium: new URLSearchParams(location.search).get('utm_medium') || '',
      utm_campaign: new URLSearchParams(location.search).get('utm_campaign') || '',
      campaign_code: new URLSearchParams(location.search).get('campaign') || '',
      website: $('publicWebsite').value
    };
    if (!payload.email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payload.email)) { status.textContent = 'Une adresse e-mail valide est obligatoire.'; return; }
    button.disabled = true;
    button.textContent = 'Transmission…';
    try {
      const config = window.LS_PSYCHOPEDA_CANDIDATE_CONFIG || {};
      if (!config.supabaseUrl || !config.publishableKey) throw new Error('Le service de demande n’est pas configuré.');
      const supabaseBase = config.supabaseUrl.endsWith('/') ? config.supabaseUrl.slice(0, -1) : config.supabaseUrl;
      const response = await fetch(`${supabaseBase}/functions/v1/submit-service-request`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: config.publishableKey }, body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'Envoi impossible.');
      status.textContent = result.reference
        ? `Demande enregistrée. Référence : ${result.reference}. La Direction doit encore examiner votre dossier. Aucun paiement ni compte n’est confirmé.`
        : 'Demande reçue.';
      status.style.color = '#8de3a8';
      form.reset();
    } catch (error) {
      status.textContent = error.message || 'Service momentanément indisponible. Contactez la Direction sur WhatsApp.';
      status.style.color = '#ff9b8d';
    } finally {
      button.disabled = false;
      button.textContent = 'Envoyer ma demande';
    }
  });
})();
