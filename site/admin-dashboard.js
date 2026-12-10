const config = window.LS_PSYCHOPEDA_ADMIN_CONFIG;
const $ = (id) => document.getElementById(id);
const state = {
  client: null,
  user: null,
  profiles: [],
  inscriptions: [],
  payments: [],
  homework: [],
  tickets: [],
  requests: [],
  loading: false,
  refreshPromise: null,
  channel: null,
  pollHandle: null
};

const LABELS = {
  payment: { pending: 'En attente', confirmed: 'Confirmé', rejected: 'Rejeté' },
  request: { received: 'Reçue', in_review: 'En cours', completed: 'Traitée', cancelled: 'Annulée' },
  ticket: { received: 'Reçu', in_progress: 'En cours', waiting_candidate: 'Attente candidat', resolved: 'Résolu', closed: 'Clôturé' },
  access: { active: 'Actif', veille: 'En veille' },
  homework: { submitted: 'À corriger', received: 'Reçue', in_correction: 'En correction', returned: 'Corrigée' }
};

function el(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined && text !== null) item.textContent = String(text);
  return item;
}

function add(parent, child) {
  parent.append(child);
  return child;
}

function money(value) {
  const amount = Number(value || 0);
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount) + ' F CFA';
}

function date(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed);
}

function toast(message, kind) {
  const item = el('div', 'toast' + (kind ? ' ' + kind : ''), message);
  $('toastRegion').append(item);
  window.setTimeout(() => item.remove(), 5200);
}

function setBanner(message, kind) {
  const banner = $('globalState');
  banner.textContent = message;
  banner.className = 'state-banner' + (kind ? ' ' + kind : '');
}

function setLoginMessage(message, kind) {
  const box = $('loginMessage');
  box.textContent = message || '';
  box.style.color = kind === 'success' ? '#a7e7bd' : kind === 'error' ? '#ffaaa2' : '#c4ccd5';
}

function setAuthenticated(show) {
  $('loginPanel').classList.toggle('hidden', show);
  $('dashboard').classList.toggle('hidden', !show);
  $('signOut').classList.toggle('hidden', !show);
  $('refreshAll').disabled = !show;
}

function statusChip(value, type) {
  const chip = el('span', 'chip');
  const label = LABELS[type]?.[value] || value || 'Non renseigné';
  chip.textContent = label;
  if (['confirmed', 'completed', 'returned', 'resolved', 'active', 'full'].includes(value)) chip.classList.add('good');
  if (['pending', 'received', 'in_review', 'in_progress', 'waiting_candidate', 'submitted', 'in_correction', 'partial', 'veille'].includes(value)) chip.classList.add('warn');
  if (['rejected', 'cancelled', 'closed'].includes(value)) chip.classList.add('bad');
  return chip;
}

function kpi(label, value, foot) {
  const card = el('article', 'kpi-card');
  add(card, el('small', '', label));
  add(card, el('strong', '', value));
  if (foot) add(card, el('span', 'kpi-foot', foot));
  return card;
}

async function edge(name, payload, method) {
  const { data } = await state.client.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Session administrateur expirée. Reconnectez-vous.');
  const response = await fetch(config.supabaseUrl + '/functions/v1/' + name, {
    method: method || (payload ? 'POST' : 'GET'),
    headers: {
      apikey: config.publishableKey,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    body: payload ? JSON.stringify(payload) : undefined
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok === false) throw new Error(result.error || 'Opération impossible : ' + name);
  return result;
}

async function verifyAdmin(session) {
  if (!session?.user?.id) return false;
  const { data, error } = await state.client
    .from('profiles')
    .select('id,role,display_name,email')
    .eq('id', session.user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.role !== 'admin') return false;
  state.user = session.user;
  $('adminIdentity').textContent = data.display_name || data.email || session.user.email || 'Administrateur';
  return true;
}

async function startSession(session) {
  if (!session) {
    state.user = null;
    setAuthenticated(false);
    stopLiveUpdates();
    return;
  }
  try {
    const valid = await verifyAdmin(session);
    if (!valid) {
      await state.client.auth.signOut();
      setAuthenticated(false);
      setLoginMessage('Ce compte ne possède pas les droits administrateur.', 'error');
      toast('Accès refusé : rôle administrateur requis.', 'error');
      return;
    }
    setAuthenticated(true);
    setBanner('Session administrateur vérifiée. Lecture des données réelles…', 'loading');
    await refreshAll();
    startLiveUpdates();
  } catch (error) {
    setAuthenticated(false);
    setLoginMessage(error.message || 'Vérification du compte impossible.', 'error');
    setBanner('Vérification de la session impossible.', 'error');
  }
}

async function fetchAllRows(table, columns, configure) {
  const rows = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    let query = state.client.from(table).select(columns);
    if (configure) query = configure(query);
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) throw error;
    const batch = data || [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }
  return rows;
}

async function loadDatabaseRows() {
  const [profiles, inscriptions, payments] = await Promise.all([
    fetchAllRows('profiles', 'id,role,display_name,email,phone,concours,access_mode,access_mode_reason,created_at',
      query => query.eq('role', 'candidate').order('created_at', { ascending: false })),
    fetchAllRows('inscriptions', 'id,user_id,formation,status,tuition_due,registration_fee,created_at,approved_at',
      query => query.order('created_at', { ascending: false })),
    fetchAllRows('payments', 'id,user_id,candidate_name,candidate_phone,amount,method,reference,status,payment_type,service_code,service_label,inscription_id,service_request_id,diagnostic_request_id,proof_path,submitted_at,created_at,verified_at',
      query => query.order('submitted_at', { ascending: false }))
  ]);
  state.profiles = profiles;
  state.inscriptions = inscriptions;
  state.payments = payments;
}
async function loadWorkflowRows() {
  const results = await Promise.all([
    edge('admin-list-homework', null, 'GET'),
    edge('admin-list-support-tickets', null, 'GET'),
    edge('admin-list-service-requests', null, 'GET')
  ]);
  state.homework = results[0].assignments || [];
  state.tickets = results[1].tickets || [];
  state.requests = results[2].requests || [];
}

async function refreshAll() {
  if (!state.client || !state.user) return;
  if (state.refreshPromise) return state.refreshPromise;
  state.refreshPromise = (async () => {
    state.loading = true;
    $('refreshAll').disabled = true;
    setBanner('Actualisation des données depuis Supabase…', 'loading');
    try {
      await Promise.all([loadDatabaseRows(), loadWorkflowRows()]);
      renderAll();
      $('lastRefresh').textContent = 'Dernière actualisation : ' + date(new Date().toISOString());
      setBanner('Données actualisées. Les opérations affichées proviennent de Supabase TEST.', 'success');
    } catch (error) {
      setBanner('Erreur Supabase : ' + (error.message || 'lecture impossible') + '. Les données non chargées ne sont pas remplacées par des valeurs fictives.', 'error');
      toast('Échec de lecture Supabase : ' + (error.message || 'erreur inconnue'), 'error');
    } finally {
      state.loading = false;
      $('refreshAll').disabled = false;
      state.refreshPromise = null;
    }
  })();
  return state.refreshPromise;
}

function profileFor(userId) {
  return state.profiles.find(profile => profile.id === userId) || null;
}

function accessFor(profile) {
  const rows = state.inscriptions.filter(row => row.user_id === profile.id);
  if (!rows.length) return [{ formation: profile.concours || 'Parcours non renseigné', level: 'En attente' }];
  return rows.map(row => {
    if (row.status !== 'approved') return { formation: row.formation, level: 'En attente' };
    const registrationRequired = Number(row.registration_fee || 0) > 0;
    const registrationPaid = !registrationRequired || state.payments.some(payment =>
      payment.inscription_id === row.id &&
      payment.user_id === profile.id &&
      payment.payment_type === 'inscription' &&
      payment.status === 'confirmed'
    );
    if (!registrationPaid) return { formation: row.formation, level: 'En attente' };
    const tuitionPaid = state.payments.filter(payment =>
      payment.inscription_id === row.id &&
      payment.user_id === profile.id &&
      ['tuition', 'scolarite'].includes(payment.payment_type) &&
      payment.status === 'confirmed'
    ).reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const due = Number(row.tuition_due || 0);
    if (due <= 0) return { formation: row.formation, level: 'En attente', paid: tuitionPaid, due: due };
    let level = 'Gratuit';
    if (due > 0 && tuitionPaid >= due) level = 'Complet';
    else if (due > 0 && tuitionPaid >= Math.ceil(due / 2)) level = 'Partiel';
    return { formation: row.formation, level: level, paid: tuitionPaid, due: due };
  });
}

function candidateSearchRows() {
  const search = $('candidateSearch').value.trim().toLowerCase();
  const contest = $('candidateContestFilter').value;
  const accountStatus = $('candidateStatusFilter').value;
  const accessLevel = $('candidateLevelFilter').value;
  return state.profiles.filter(profile => {
    const levels = accessFor(profile);
    const contestValues = [profile.concours || '', ...levels.map(item => item.formation || '')];
    const matchesSearch = !search || [profile.display_name, profile.email, profile.concours].some(value => String(value || '').toLowerCase().includes(search));
    const matchesContest = !contest || contestValues.some(value => value.toLowerCase() === contest.toLowerCase());
    const matchesStatus = !accountStatus || profile.access_mode === accountStatus;
    const matchesLevel = !accessLevel || levels.some(item => item.level === accessLevel);
    return matchesSearch && matchesContest && matchesStatus && matchesLevel;
  });
}

function renderCandidates() {
  const list = $('candidateList');
  list.replaceChildren();
  const contests = new Set();
  state.profiles.forEach(profile => {
    if (profile.concours) contests.add(profile.concours);
    accessFor(profile).forEach(item => { if (item.formation) contests.add(item.formation); });
  });
  const filter = $('candidateContestFilter');
  const current = filter.value;
  filter.replaceChildren(el('option', '', 'Tous les concours'));
  filter.firstChild.value = '';
  Array.from(contests).sort().forEach(contest => {
    const option = el('option', '', contest);
    option.value = contest;
    filter.append(option);
  });
  filter.value = current;
  const rows = candidateSearchRows();
  $('candidateCount').textContent = rows.length + ' candidat' + (rows.length > 1 ? 's' : '');
  if (!rows.length) {
    list.append(el('p', 'empty-state', state.profiles.length ? 'Aucun candidat ne correspond aux filtres.' : 'Aucun profil candidat enregistré.'));
    return;
  }
  rows.forEach(profile => {
    const card = el('article', 'record-card');
    const top = el('div', 'record-top');
    const title = el('div', 'record-title');
    add(title, el('strong', '', profile.display_name || 'Nom non renseigné'));
    add(title, el('small', '', (profile.email || 'E-mail non renseigné') + ' · ' + (profile.concours || 'Concours non précisé')));
    top.append(title, statusChip(profile.access_mode, 'access'));
    card.append(top);
    const meta = el('div', 'record-meta');
    add(meta, el('span', 'chip', 'Compte : ' + (profile.access_mode === 'active' ? 'Actif' : 'En veille')));
    accessFor(profile).forEach(item => {
      const chip = el('span', 'chip ' + (item.level === 'Complet' ? 'good' : item.level === 'Partiel' ? 'warn' : ''), item.formation + ' : ' + item.level);
      meta.append(chip);
    });
    add(meta, el('span', 'chip', 'Inscrit le ' + date(profile.created_at)));
    card.append(meta);
    if (profile.access_mode === 'veille' && profile.access_mode_reason) add(card, el('p', 'muted small-note', 'Motif de veille : ' + profile.access_mode_reason));
    const actions = el('div', 'record-actions');
    const button = el('button', 'button ' + (profile.access_mode === 'active' ? 'button-danger' : 'button-success'), profile.access_mode === 'active' ? 'Suspendre l’accès' : 'Réactiver l’accès');
    button.type = 'button';
    button.addEventListener('click', () => changeCandidateAccess(profile));
    actions.append(button);
    card.append(actions);
    list.append(card);
  });
}

async function changeCandidateAccess(profile) {
  const next = profile.access_mode === 'active' ? 'veille' : 'active';
  const reason = next === 'veille' ? window.prompt('Motif de suspension (minimum 5 caractères) :', 'Suspension administrative') : null;
  if (next === 'veille' && (!reason || reason.trim().length < 5)) {
    toast('Suspension annulée : un motif de 5 caractères minimum est requis.', 'info');
    return;
  }
  try {
    const { data, error } = await state.client.rpc('admin_set_candidate_access_mode', {
      p_candidate_id: profile.id,
      p_access_mode: next,
      p_reason: reason
    });
    if (error) throw error;
    if (!data || data.access_mode !== next) throw new Error('La base n’a pas confirmé le nouveau mode d’accès.');
    toast(next === 'active' ? 'Accès candidat réactivé et enregistré dans Supabase.' : 'Accès candidat suspendu et enregistré dans Supabase.', 'success');
    await refreshAll();
  } catch (error) {
    toast('Modification non enregistrée : ' + (error.message || 'erreur Supabase'), 'error');
  }
}

function contestForPayment(payment) {
  const profile = profileFor(payment.user_id);
  if (profile?.concours) return profile.concours;
  const inscription = state.inscriptions.find(row => row.id === payment.inscription_id);
  return inscription?.formation || 'Non renseigné';
}

function formulaForPayment(payment) {
  return payment.service_label || ({
    inscription: 'Inscription',
    tuition: 'Scolarité',
    scolarite: 'Scolarité',
    auscultation: 'Auscultation',
    coffre_fort: 'Coffre-fort',
    guides_premium: 'Guides Premium',
    other: 'Service complémentaire'
  }[payment.payment_type] || 'Autre');
}

function groupRevenue(rows, keyFn) {
  const totals = new Map();
  rows.filter(row => row.status === 'confirmed').forEach(row => {
    const key = keyFn(row);
    totals.set(key, (totals.get(key) || 0) + Number(row.amount || 0));
  });
  return Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
}

function renderBreakdown(containerId, entries) {
  const box = $(containerId);
  box.replaceChildren();
  if (!entries.length) {
    box.append(el('p', 'empty-state', 'Aucun paiement confirmé.'));
    return;
  }
  entries.forEach(([label, amount]) => {
    const row = el('div', 'breakdown-row');
    row.append(el('span', '', label), el('strong', '', money(amount)));
    box.append(row);
  });
}

function renderFinance() {
  const confirmed = state.payments.filter(row => row.status === 'confirmed');
  const pending = state.payments.filter(row => row.status === 'pending');
  const rejected = state.payments.filter(row => row.status === 'rejected');
  const total = rows => rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const box = $('financeKpis');
  box.replaceChildren(
    kpi('Total encaissé', money(total(confirmed)), confirmed.length + ' paiement(s) confirmé(s)'),
    kpi('Montants en attente', money(total(pending)), pending.length + ' paiement(s)'),
    kpi('Montants rejetés', money(total(rejected)), rejected.length + ' paiement(s)'),
    kpi('Paiements enregistrés', String(state.payments.length), 'Tous statuts confondus')
  );
  renderBreakdown('revenueByContest', groupRevenue(state.payments, contestForPayment));
  renderBreakdown('revenueByFormula', groupRevenue(state.payments, formulaForPayment));
  $('paymentTotalCount').textContent = state.payments.length + ' paiement(s)';
  renderPayments();
}

function renderPayments() {
  const list = $('paymentList');
  list.replaceChildren();
  const query = $('paymentSearch').value.trim().toLowerCase();
  const status = $('paymentStatusFilter').value;
  const rows = state.payments.filter(payment => {
    const profile = profileFor(payment.user_id);
    const haystack = [profile?.display_name, profile?.email, payment.candidate_name, payment.reference, payment.service_label, payment.payment_type].join(' ').toLowerCase();
    return (!query || haystack.includes(query)) && (!status || payment.status === status);
  });
  if (!rows.length) {
    list.append(el('p', 'empty-state', state.payments.length ? 'Aucun paiement ne correspond aux filtres.' : 'Aucun paiement enregistré.'));
    return;
  }
  rows.forEach(payment => {
    const profile = profileFor(payment.user_id);
    const card = el('article', 'record-card');
    const top = el('div', 'record-top');
    const title = el('div', 'record-title');
    add(title, el('strong', '', (profile?.display_name || payment.candidate_name || 'Candidat') + ' · ' + money(payment.amount)));
    add(title, el('small', '', formulaForPayment(payment) + ' · ' + contestForPayment(payment) + ' · ' + (payment.reference || payment.id)));
    top.append(title, statusChip(payment.status, 'payment'));
    card.append(top);
    const meta = el('div', 'record-meta');
    add(meta, el('span', 'chip', 'Méthode : ' + (payment.method || '—')));
    add(meta, el('span', 'chip', 'Soumis le ' + date(payment.submitted_at || payment.created_at)));
    if (payment.verified_at) add(meta, el('span', 'chip', 'Décidé le ' + date(payment.verified_at)));
    card.append(meta);
    if (payment.proof_path) {
      const proof = el('button', 'button button-outline', 'Ouvrir le justificatif');
      proof.type = 'button';
      proof.addEventListener('click', async () => {
        proof.disabled = true;
        try {
          const { data, error } = await state.client.storage.from(config.paymentProofBucket).createSignedUrl(payment.proof_path, 300);
          if (error) throw error;
          if (!data?.signedUrl) throw new Error('Lien sécurisé indisponible.');
          window.open(data.signedUrl, '_blank', 'noopener');
        } catch (error) {
          toast('Justificatif non accessible : ' + error.message, 'error');
        } finally {
          proof.disabled = false;
        }
      });
      card.append(proof);
    }
    if (payment.status === 'pending') {
      const actions = el('div', 'record-actions');
      const confirm = el('button', 'button button-success', 'Confirmer le paiement');
      const reject = el('button', 'button button-danger', 'Rejeter');
      confirm.type = reject.type = 'button';
      confirm.addEventListener('click', () => decidePayment(payment, 'confirmed'));
      reject.addEventListener('click', () => decidePayment(payment, 'rejected'));
      actions.append(confirm, reject);
      card.append(actions);
    }
    list.append(card);
  });
}

async function decidePayment(payment, decision) {
  const reason = decision === 'rejected' ? window.prompt('Motif obligatoire du rejet :') : null;
  if (decision === 'rejected' && (!reason || !reason.trim())) {
    toast('Rejet annulé : le motif est obligatoire.', 'info');
    return;
  }
  try {
    const result = await edge('admin-verify-payment', {
      payment_id: payment.id,
      decision: decision,
      reason: reason ? reason.trim() : null
    });
    if (!result.ok) throw new Error(result.error || 'La base n’a pas confirmé la décision.');
    toast(decision === 'confirmed' ? 'Paiement confirmé dans Supabase. Les droits sont recalculés.' : 'Paiement rejeté dans Supabase.', 'success');
    await refreshAll();
  } catch (error) {
    toast('Décision non enregistrée : ' + (error.message || 'erreur'), 'error');
  }
}

function renderOverview() {
  const candidates = state.profiles.length;
  const active = state.profiles.filter(row => row.access_mode === 'active').length;
  const waiting = state.profiles.filter(row => row.access_mode === 'veille').length;
  const submissions = state.homework.flatMap(item => item.homework_submissions || []);
  const homeworkPending = submissions.filter(row => ['submitted', 'received', 'in_correction'].includes(row.status)).length;
  const homeworkReturned = submissions.filter(row => row.status === 'returned').length;
  const requestOpen = state.requests.filter(row => row.request_status === 'received').length;
  const requestInProgress = state.requests.filter(row => row.request_status === 'in_review').length;
  const requestDone = state.requests.filter(row => row.request_status === 'completed').length;
  const box = $('overviewKpis');
  box.replaceChildren(
    kpi('Candidats inscrits', String(candidates), active + ' actifs · ' + waiting + ' en veille'),
    kpi('Devoirs soumis', String(submissions.length), homeworkPending + ' à corriger · ' + homeworkReturned + ' corrigés'),
    kpi('Demandes ouvertes', String(requestOpen), 'Demandes de service reçues'),
    kpi('Demandes en cours / traitées', String(requestInProgress + requestDone), requestInProgress + ' en cours · ' + requestDone + ' traitées')
  );
  $('requestCount').textContent = state.requests.length;
  $('paymentCount').textContent = state.payments.length;
  const requestBox = $('overviewRequests');
  requestBox.replaceChildren();
  state.requests.slice(0, 5).forEach(row => {
    const line = el('div', 'compact-row');
    line.append(el('span', '', (row.reference || row.id) + ' · ' + (row.full_name || 'Candidat')), statusChip(row.request_status, 'request'));
    requestBox.append(line);
  });
  if (!state.requests.length) requestBox.append(el('p', 'empty-state', 'Aucune demande enregistrée.'));
  const paymentBox = $('overviewPayments');
  paymentBox.replaceChildren();
  state.payments.slice(0, 5).forEach(row => {
    const profile = profileFor(row.user_id);
    const line = el('div', 'compact-row');
    line.append(el('span', '', (profile?.display_name || row.candidate_name || 'Candidat') + ' · ' + money(row.amount)), statusChip(row.status, 'payment'));
    paymentBox.append(line);
  });
  if (!state.payments.length) paymentBox.append(el('p', 'empty-state', 'Aucun paiement enregistré.'));
}

function renderHomework() {
  const box = $('homeworkList');
  box.replaceChildren();
  const submissions = state.homework.flatMap(assignment =>
    (assignment.homework_submissions || []).map(submission => ({ ...submission, assignment }))
  );
  if (!submissions.length) {
    box.append(el('p', 'empty-state', state.homework.length ? 'Aucune copie remise pour les devoirs publiés.' : 'Aucun devoir enregistré.'));
    return;
  }
  submissions.sort((a, b) => new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0));
  submissions.forEach(submission => {
    const profile = profileFor(submission.user_id);
    const card = el('article', 'record-card');
    const top = el('div', 'record-top');
    const title = el('div', 'record-title');
    add(title, el('strong', '', (profile?.display_name || 'Candidat') + ' · ' + (submission.assignment.title || 'Devoir')));
    add(title, el('small', '', (submission.assignment.subject || 'Matière non précisée') + ' · ' + (submission.assignment.formation || 'Formation non précisée') + ' · ' + date(submission.submitted_at)));
    top.append(title, statusChip(submission.status, 'homework'));
    card.append(top);
    if (submission.submission_text) add(card, el('p', '', submission.submission_text));
    if (submission.attachment_path) add(card, el('p', 'muted small-note', 'Pièce jointe : ' + submission.attachment_path));
    if (submission.status !== 'returned') {
      const form = el('form', 'record-form full-form');
      const gradeLabel = el('label', '', 'Note / 20');
      const grade = el('input');
      grade.type = 'number'; grade.min = '0'; grade.max = '20'; grade.step = '0.25'; grade.value = submission.grade ?? '';
      gradeLabel.append(grade);
      const feedbackLabel = el('label', '', 'Correction et appréciation');
      const feedback = el('textarea');
      feedback.required = true; feedback.minLength = 5; feedback.maxLength = 5000;
      feedback.value = submission.feedback || '';
      feedback.placeholder = 'Saisir les remarques, corrections et conseils…';
      feedbackLabel.append(feedback);
      const save = el('button', 'button button-primary', 'Enregistrer la correction');
      save.type = 'submit';
      form.append(gradeLabel, feedbackLabel, save);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (grade.value !== '' && (Number(grade.value) < 0 || Number(grade.value) > 20)) {
          toast('La note doit être comprise entre 0 et 20.', 'error');
          return;
        }
        save.disabled = true;
        try {
          const payload = { submission_id: submission.id, feedback: feedback.value.trim() };
          if (grade.value !== '') payload.grade = Number(grade.value);
          const result = await edge('admin-return-homework', payload);
          if (!result.ok) throw new Error(result.error || 'Correction non enregistrée.');
          toast('Correction enregistrée dans Supabase et copie retournée au candidat.', 'success');
          await refreshAll();
        } catch (error) {
          toast('Correction non enregistrée : ' + error.message, 'error');
          save.disabled = false;
        }
      });
      card.append(form);
    } else {
      add(card, el('p', 'muted small-note', 'Correction retournée · Note : ' + (submission.grade ?? 'Non notée') + ' / 20'));
      if (submission.feedback) add(card, el('p', '', submission.feedback));
    }
    box.append(card);
  });
}

function renderServiceRequests() {
  const box = $('serviceRequestList');
  box.replaceChildren();
  if (!state.requests.length) {
    box.append(el('p', 'empty-state', 'Aucune demande de service.'));
    return;
  }
  state.requests.forEach(request => {
    const card = el('article', 'record-card');
    const top = el('div', 'record-top');
    const title = el('div', 'record-title');
    add(title, el('strong', '', (request.reference || request.id) + ' · ' + (request.full_name || 'Candidat')));
    add(title, el('small', '', (request.service_type || 'Service') + ' · ' + (request.target_exam || request.pathway || 'Concours non précisé') + ' · ' + (request.email || request.phone || 'Contact non renseigné') + ' · ' + date(request.created_at)));
    top.append(title, statusChip(request.request_status, 'request'));
    card.append(top);
    const requestMessage = request.details && (request.details.message || request.details.description);
    if (requestMessage) add(card, el('p', '', requestMessage));
    const meta = el('div', 'record-meta');
    add(meta, el('span', 'chip', 'Paiement : ' + (LABELS.payment[request.payment_status] || request.payment_status)));
    add(meta, el('span', 'chip', 'Montant : ' + money(request.expected_amount)));
    add(meta, el('span', 'chip', 'Livrable : ' + (request.deliverable_status || 'not_started')));
    card.append(meta);
    if (request.request_status !== 'completed' && request.request_status !== 'cancelled') {
      const form = el('form', 'record-form full-form');
      const statusLabel = el('label', '', 'Nouveau statut');
      const select = el('select');
      [['in_review', 'En cours de traitement'], ['completed', 'Traitée / livrée'], ['cancelled', 'Annulée']].forEach(([value, label]) => {
        const option = el('option', '', label); option.value = value; select.append(option);
      });
      select.value = request.request_status === 'received' ? 'in_review' : request.request_status;
      statusLabel.append(select);
      const noteLabel = el('label', '', 'Note de livraison (obligatoire pour clôturer)');
      const note = el('textarea');
      note.maxLength = 5000; note.placeholder = 'Décrire précisément le livrable remis au candidat.';
      note.value = request.deliverable_note || '';
      noteLabel.append(note);
      const save = el('button', 'button button-primary', 'Enregistrer');
      save.type = 'submit';
      form.append(statusLabel, noteLabel, save);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (select.value === 'completed' && note.value.trim().length < 5) {
          toast('La note de livraison doit comporter au moins 5 caractères.', 'error');
          return;
        }
        save.disabled = true;
        try {
          const result = await edge('admin-update-service-request', {
            request_id: request.id,
            request_status: select.value,
            deliverable_note: note.value.trim()
          });
          if (!result.ok) throw new Error(result.error || 'Demande non mise à jour.');
          toast('Statut de la demande enregistré dans Supabase.', 'success');
          await refreshAll();
        } catch (error) {
          toast('Demande non mise à jour : ' + error.message, 'error');
          save.disabled = false;
        }
      });
      card.append(form);
    }
    box.append(card);
  });
}

function renderTickets() {
  const box = $('ticketList');
  box.replaceChildren();
  if (!state.tickets.length) {
    box.append(el('p', 'empty-state', 'Aucun ticket d’assistance.'));
    return;
  }
  state.tickets.forEach(ticket => {
    const profile = profileFor(ticket.user_id);
    const card = el('article', 'record-card');
    const top = el('div', 'record-top');
    const title = el('div', 'record-title');
    add(title, el('strong', '', (ticket.reference || ticket.id) + ' · ' + (profile?.display_name || ticket.email || 'Candidat')));
    add(title, el('small', '', ticket.subject + ' · ' + ticket.category + ' · ' + date(ticket.created_at)));
    top.append(title, statusChip(ticket.status, 'ticket'));
    card.append(top);
    add(card, el('p', '', ticket.description || ''));
    (ticket.support_ticket_messages || []).forEach(message => {
      add(card, el('p', 'muted small-note', (message.sender_role === 'admin' ? 'Équipe : ' : 'Candidat : ') + message.message));
    });
    if (!['resolved', 'closed'].includes(ticket.status)) {
      const form = el('form', 'record-form full-form');
      const statusLabel = el('label', '', 'Statut');
      const select = el('select');
      [['received', 'Reçu'], ['in_progress', 'En cours'], ['waiting_candidate', 'Attente candidat'], ['resolved', 'Résolu'], ['closed', 'Clôturé']].forEach(([value, label]) => {
        const option = el('option', '', label); option.value = value; select.append(option);
      });
      select.value = ticket.status;
      statusLabel.append(select);
      const messageLabel = el('label', '', 'Réponse au candidat');
      const message = el('textarea');
      message.maxLength = 5000; message.placeholder = 'Réponse facultative à ajouter au fil du ticket.';
      messageLabel.append(message);
      const save = el('button', 'button button-primary', 'Mettre à jour le ticket');
      save.type = 'submit';
      form.append(statusLabel, messageLabel, save);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        save.disabled = true;
        try {
          const result = await edge('admin-update-support-ticket', {
            ticket_id: ticket.id,
            status: select.value,
            message: message.value.trim()
          });
          if (!result.ok) throw new Error(result.error || 'Ticket non mis à jour.');
          toast('Ticket d’assistance enregistré dans Supabase.', 'success');
          await refreshAll();
        } catch (error) {
          toast('Ticket non mis à jour : ' + error.message, 'error');
          save.disabled = false;
        }
      });
      card.append(form);
    }
    box.append(card);
  });
}

function renderWorkKpis() {
  const submissions = state.homework.flatMap(item => item.homework_submissions || []);
  const pending = submissions.filter(row => ['submitted', 'received', 'in_correction'].includes(row.status)).length;
  const returned = submissions.filter(row => row.status === 'returned').length;
  const openRequests = state.requests.filter(row => row.request_status === 'received').length;
  const activeRequests = state.requests.filter(row => row.request_status === 'in_review').length;
  const doneRequests = state.requests.filter(row => row.request_status === 'completed').length;
  $('workKpis').replaceChildren(
    kpi('Devoirs soumis', String(submissions.length), pending + ' à corriger · ' + returned + ' corrigés'),
    kpi('Demandes ouvertes', String(openRequests), 'Statut received'),
    kpi('Demandes en cours', String(activeRequests), 'Statut in_review'),
    kpi('Demandes traitées', String(doneRequests), 'Statut completed')
  );
}

function renderAll() {
  renderOverview();
  renderCandidates();
  renderFinance();
  renderWorkKpis();
  renderHomework();
  renderServiceRequests();
  renderTickets();
}

function startLiveUpdates() {
  stopLiveUpdates();
  try {
    state.channel = state.client.channel('ls-psychopeda-admin-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, refreshAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inscriptions' }, refreshAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, refreshAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'homework_submissions' }, refreshAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets' }, refreshAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'candidate_service_requests' }, refreshAll)
      .subscribe();
  } catch (error) {
    console.warn('Realtime indisponible, actualisation périodique conservée.', error);
  }
  state.pollHandle = window.setInterval(() => {
    if (document.visibilityState === 'visible') refreshAll();
  }, 45000);
}

function stopLiveUpdates() {
  if (state.channel) state.client.removeChannel(state.channel);
  state.channel = null;
  if (state.pollHandle) window.clearInterval(state.pollHandle);
  state.pollHandle = null;
}

function wireEvents() {
  $('loginForm').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('loginButton');
    button.disabled = true;
    setLoginMessage('Vérification des identifiants…');
    try {
      const { data, error } = await state.client.auth.signInWithPassword({
        email: $('adminEmail').value.trim(),
        password: $('adminPassword').value
      });
      if (error) throw error;
      const valid = await verifyAdmin(data.session);
      if (!valid) {
        await state.client.auth.signOut();
        throw new Error('Ce compte ne possède pas les droits administrateur.');
      }
      setLoginMessage('Connexion administrateur établie.', 'success');
      await startSession(data.session);
    } catch (error) {
      setLoginMessage(error.message || 'Connexion impossible.', 'error');
    } finally {
      button.disabled = false;
    }
  });

  $('signOut').addEventListener('click', async () => {
    stopLiveUpdates();
    const { error } = await state.client.auth.signOut();
    if (error) toast('Déconnexion impossible : ' + error.message, 'error');
    else {
      setAuthenticated(false);
      toast('Session fermée.', 'success');
    }
  });

  $('refreshAll').addEventListener('click', refreshAll);
  $('refreshHomework').addEventListener('click', async () => { try { await loadWorkflowRows(); renderWorkKpis(); renderHomework(); toast('Devoirs actualisés.', 'success'); } catch (error) { toast(error.message, 'error'); } });
  $('refreshRequests').addEventListener('click', async () => { try { const result = await edge('admin-list-service-requests', null, 'GET'); state.requests = result.requests || []; renderOverview(); renderWorkKpis(); renderServiceRequests(); toast('Demandes actualisées.', 'success'); } catch (error) { toast(error.message, 'error'); } });
  $('refreshTickets').addEventListener('click', async () => { try { const result = await edge('admin-list-support-tickets', null, 'GET'); state.tickets = result.tickets || []; renderTickets(); toast('Tickets actualisés.', 'success'); } catch (error) { toast(error.message, 'error'); } });

  $('candidateSearch').addEventListener('input', renderCandidates);
  $('candidateContestFilter').addEventListener('change', renderCandidates);
  $('candidateStatusFilter').addEventListener('change', renderCandidates);
  $('candidateLevelFilter').addEventListener('change', renderCandidates);
  $('paymentSearch').addEventListener('input', renderPayments);
  $('paymentStatusFilter').addEventListener('change', renderPayments);

  document.querySelectorAll('[data-tab]').forEach(button => {
    button.addEventListener('click', () => {
      document.querySelectorAll('[data-tab]').forEach(tab => {
        const active = tab === button;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.add('hidden'));
      $('panel-' + button.dataset.tab).classList.remove('hidden');
    });
  });
}

async function init() {
  if (!config || config.environment !== 'test' || config.projectRef !== 'efwkgksgpcwjcjbzwtia' ||
      config.supabaseUrl !== 'https://efwkgksgpcwjcjbzwtia.supabase.co' ||
      !config.publishableKey || !window.supabase?.createClient) {
    setLoginMessage('Configuration Supabase TEST absente ou invalide.', 'error');
    $('connectionState').textContent = 'Configuration invalide';
    $('connectionState').classList.remove('online');
    return;
  }
  state.client = window.supabase.createClient(config.supabaseUrl, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'lspsychopeda-admin-test-v1' },
    global: { headers: { 'X-Client-Info': 'ls-psychopeda-admin-github-pages-test' } }
  });
  $('connectionState').textContent = 'Supabase TEST configuré';
  $('connectionState').classList.add('online');
  wireEvents();
  const { data, error } = await state.client.auth.getSession();
  if (error) {
    setLoginMessage('Lecture de session impossible : ' + error.message, 'error');
    return;
  }
  if (data.session) await startSession(data.session);
  state.client.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      state.user = null;
      setAuthenticated(false);
      stopLiveUpdates();
    } else if (event === 'SIGNED_IN' && session) {
      startSession(session);
    }
  });
}

init();