import { normalizePhone, isValidIvoryCoastPhone, formatCfa, paymentStatusLabel, paymentTypeLabel } from './candidate-domain.js';

// Sécurité par défaut : aucun accès distant tant qu’un environnement explicitement autorisé
// (TEST exact ou PRODUCTION exacte avec allowProduction=true) n’est pas configuré.
const integration = window.LS_PSYCHOPEDA_CANDIDATE_CONFIG ?? null;
const paymentProofBucket = integration?.paymentProofBucket || 'payment-proofs';
const premiumDocumentsBucket = integration?.premiumDocumentsBucket || 'premium-documents';
let client = null;
const allowedTest = integration?.environment === 'test' && integration?.projectRef === 'efwkgksgpcwjcjbzwtia';
const allowedProduction = integration?.environment === 'production' && integration?.allowProduction === true && integration?.projectRef === 'gsjuduwnqnrpaxrekiwc';
if ((allowedTest || allowedProduction)
    && integration?.supabaseUrl
    && integration?.publishableKey
    && window.supabase?.createClient) {
  try {
    const endpoint = new URL(integration.supabaseUrl);
    if (endpoint.protocol === 'https:' && endpoint.hostname === `${integration.projectRef}.supabase.co`) {
      client = window.supabase.createClient(integration.supabaseUrl, integration.publishableKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: allowedTest ? 'lspsychopeda-candidate-auth-test-v3' : 'lspsychopeda-candidate-auth-production-v1'
        }
      });
    }
  } catch {
    client = null;
  }
}

const $ = (id) => document.getElementById(id);
function edgeFetch(name,init={}) {
  if(!integration?.supabaseUrl||!integration?.publishableKey) return Promise.reject(new Error('Configuration Supabase indisponible.'));
  const routes={
    'candidate-list-payment-adjustments':'candidate-portal-api?action=candidate-list-payment-adjustments',
    'candidate-request-payment-adjustment':'candidate-portal-api?action=candidate-request-payment-adjustment',
    'candidate-list-homework':'candidate-portal-api?action=candidate-list-homework',
    'candidate-submit-homework':'candidate-portal-api?action=candidate-submit-homework',
    'candidate-list-videos':'candidate-portal-api?action=candidate-list-videos',
    'candidate-list-support-tickets':'candidate-portal-api?action=candidate-list-support-tickets',
    'candidate-reply-support-ticket':'candidate-portal-api?action=candidate-reply-support-ticket',
    'submit-support-ticket':'candidate-portal-api?action=submit-support-ticket'
  };
  const target=routes[name]||name;
  const headers=new Headers(init.headers||{});
  headers.set('apikey',integration.publishableKey);
  return fetch(`${integration.supabaseUrl.replace(/\/$/,'')}/functions/v1/${target}`,{...init,headers});
}

const candidateActivationInFlight = new Set();
const candidateActivationComplete = new Set();
async function activateConfirmedCandidate(user) {
  if (!client || !user?.id || !user.email_confirmed_at || candidateActivationComplete.has(user.id) || candidateActivationInFlight.has(user.id)) return null;
  candidateActivationInFlight.add(user.id);
  try {
    const { data, error } = await client.functions.invoke('activate-candidate-account', { body: {} });
    if (error || !data?.ok) throw new Error(data?.error || error?.message || 'Activation du dossier indisponible.');
    candidateActivationComplete.add(user.id);
    status('signupStatus', data.message || 'Adresse e-mail confirmée et dossier candidat activé.', 'ok');
    return data;
  } catch (error) {
    status('dashboardStatus', error.message || 'Votre compte est confirmé, mais l’activation du dossier reste en attente. Contactez la Direction.', 'error');
    return null;
  } finally {
    candidateActivationInFlight.delete(user.id);
  }
}

let currentUser = null;
let diagnosticRequestId = null;
let candidateServiceRequests = [];
let candidateDiagnosticRequests = [];
let candidateInscriptions = [];
let candidatePayments = [];
let selectedInscriptionId = null;
let serviceRequestId = null;
let editingCourseId=null;
let editingLessonId=null;
let editingExerciseId=null;
const serviceRequestTypes = { inscription: 'registration', plan_cadenas: 'plan_cadenas', moteur_urgence: 'moteur_urgence', coffre_fort: 'coffre_fort', guides_premium: 'premium_guide' };

function status(id, message = '', kind = '') {
  const node = $(id);
  if (!node) return;
  node.textContent = message;
  node.className = `status ${kind}`.trim();
}

function showDashboard(show) {
  $('authPanel').classList.toggle('hidden', show);
  $('dashboard').classList.toggle('hidden', !show);
}

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = String(text);
  return el;
}

function addDetail(container, label, value) {
  const entry = node('div', 'item');
  entry.append(node('span', 'muted small', label));
  entry.append(node('strong', '', value || 'Non renseigné'));
  container.append(entry);
}

function safeDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fr-FR').format(date);
}


async function loadDashboard(user) {
  currentUser = user;
  showDashboard(true);
  status('dashboardStatus', 'Lecture de votre dossier et de vos informations…');

  const [profileResult, paymentsResult, inscriptionResult, coursesResult] = await Promise.all([
    client.from('profiles').select('id,display_name,phone,concours,role,access_mode,access_mode_reason,tuition_threshold_reached_at').eq('id', user.id).maybeSingle(),
    client.from('payments').select('id,amount,method,reference,status,payment_type,inscription_id,service_request_id,created_at,verified_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
    client.from('inscriptions').select('id,formation,status,approved_at,created_at,tuition_due,registration_fee').eq('user_id', user.id).order('created_at', { ascending: false }),
    client.from('courses').select('id,subject,formation,title,description,access_level,created_at').eq('is_published', true).order('created_at', { ascending: false }).limit(50)
  ]);

  if (profileResult.error || !profileResult.data) {
    status('dashboardStatus', 'Impossible de charger votre profil. Contactez la Direction pour vérification.', 'error');
    return;
  }
  const profile = profileResult.data;
  if (!['candidate', 'admin'].includes(profile.role)) {
    status('dashboardStatus', 'Ce compte ne possède pas le rôle candidat. Utilisez votre espace habituel.', 'error');
    await client.auth.signOut();
    showDashboard(false);
    return;
  }

  $('welcomeTitle').textContent = `Bienvenue, ${profile.display_name || 'candidat'}`;
  $('welcomeSub').textContent = user.email ? `Adresse e-mail : ${user.email}` : 'Compte candidat connecté.';
  $('candidateCode').textContent = 'À attribuer par la Direction';
  $('candidateCourse').textContent = profile.concours || 'À confirmer par la Direction';
  $('adminTabButton').classList.toggle('hidden', profile.role !== 'admin');

  // L'inscription est lue dans la table métier dédiée ; le seul compte Auth ne vaut pas validation.
  const dossierDetails = $('dossierDetails');
  dossierDetails.replaceChildren();
  addDetail(dossierDetails, 'Compte candidat', 'Profil authentifié');
  candidateInscriptions = inscriptionResult.data || [];
  candidatePayments = paymentsResult.data || [];
  const inscription = candidateInscriptions[0] || null;
  const inscriptionSelect=$('manualInscription');inscriptionSelect.replaceChildren(new Option('Sélectionner une inscription',''));
  for(const row of candidateInscriptions.filter(row=>['pending','approved'].includes(row.status))){const option=new Option(`${row.formation} — ${row.status}`,row.id);inscriptionSelect.append(option);}
  updateManualInscriptionVisibility();
  const inscriptionLabel = inscription?.status === 'approved' ? 'Approuvée par la Direction' : inscription?.status === 'rejected' ? 'Rejetée — contacter la Direction' : inscription ? 'En attente de validation' : 'Aucune inscription rattachée';
  addDetail(dossierDetails, 'Dossier d’inscription', inscriptionLabel);
  addDetail(dossierDetails, 'Formation déclarée', inscription?.formation || profile.concours || 'À confirmer par la Direction');
  for(const row of candidateInscriptions){addDetail(dossierDetails,`Dossier ${row.formation}`,`${row.status} · Scolarité ${row.tuition_due?formatCfa(row.tuition_due):'à fixer'} · Inscription ${formatCfa(row.registration_fee||0)}`);}
  $('registrationStatus').textContent = inscriptionLabel;
  $('diagnosticPhone').value = profile.phone || '';
  const pendingDiagnostic = await client.from('diagnostic_requests').select('id,reference,payment_status,payment_rejection_reason,request_status,admin_note').eq('user_id', user.id).in('payment_status', ['pending','rejected']).in('request_status',['received','in_review']).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!pendingDiagnostic.error && pendingDiagnostic.data?.id) {
    diagnosticRequestId = pendingDiagnostic.data.id;
    const diagnosticOption = $('manualService').querySelector('option[value="auscultation"]');
    diagnosticOption.disabled = false;
    diagnosticOption.textContent = `Auscultation — 1 000 F CFA (demande ${pendingDiagnostic.data.reference || 'en attente'})`;
    if(pendingDiagnostic.data.payment_status==='rejected')status('diagnosticRequestStatus',`Le paiement précédent a été rejeté : ${pendingDiagnostic.data.payment_rejection_reason||'motif communiqué par la Direction'}. Vous pouvez déclarer un nouveau paiement avec une nouvelle référence.`,'error');
    else if(pendingDiagnostic.data.admin_note)status('diagnosticRequestStatus',`Suivi de la Direction : ${pendingDiagnostic.data.admin_note}`,'ok');
  }
  await loadCandidateServiceRequests();
  await loadCandidateDiagnostics();
  status('dashboardStatus', inscriptionResult.error ? 'Compte connecté. Lecture du dossier d’inscription indisponible ; vérification administrative nécessaire.' : 'Compte connecté. Le statut d’inscription provient du dossier validé par la Direction.', 'ok');

  const tuitionDetails = $('tuitionDetails');
  tuitionDetails.replaceChildren();
  const accessSummaries=[];
  for(const row of candidateInscriptions){
    const paid=candidatePayments.filter(p=>p.inscription_id===row.id&&['tuition','scolarite'].includes(p.payment_type)&&p.status==='confirmed').reduce((sum,p)=>sum+Number(p.amount||0),0);
    const registrationPaid=candidatePayments.some(p=>p.inscription_id===row.id&&p.payment_type==='inscription'&&p.status==='confirmed');
    const due=Number(row.tuition_due||0);const half=Math.ceil(due/2);
    const level=row.status!=='approved'||profile.access_mode!=='active'?'dossier en attente':!registrationPaid&&Number(row.registration_fee)>0?'frais d’inscription en attente':due>0&&paid>=due?'accès complet':due>0&&paid>=half?'accès partiel':`scolarité ${formatCfa(paid)} / ${formatCfa(due)}`;
    addDetail(tuitionDetails,`Scolarité — ${row.formation}`,`${formatCfa(paid)} confirmés / ${formatCfa(due)} · ${level}`);
    accessSummaries.push(`${row.formation} : ${level}`);
  }
  if(!candidateInscriptions.length)addDetail(tuitionDetails,'Droits pédagogiques','Aucune inscription enregistrée.');
  addDetail(tuitionDetails,'État indicatif des droits',profile.access_mode==='active'?accessSummaries.join(' | ')||'En attente de dossier':'Mode veille : accès pédagogiques suspendus');

  const paymentList = $('paymentList');
  const adjustmentSelect=$('adjustmentPayment');
  if(adjustmentSelect){adjustmentSelect.replaceChildren(new Option('Sélectionner un paiement',''));for(const payment of paymentsResult.data||[])adjustmentSelect.append(new Option(`${payment.reference||payment.payment_type} — ${formatCfa(payment.amount)} — ${paymentStatusLabel(payment.status)}`,payment.id));}
  paymentList.replaceChildren();
  if (paymentsResult.error) {
    paymentList.append(node('p', 'empty', 'Historique de paiement indisponible pour le moment.'));
  } else if (!paymentsResult.data?.length) {
    paymentList.append(node('p', 'empty', 'Aucun paiement supplémentaire n’est enregistré dans votre historique de paiement.'));
  } else {
    const table = node('table');
    const thead = node('thead');
    const header = node('tr');
    ['Date','Service','Montant','Moyen','Statut'].forEach(label => header.append(node('th','',label)));
    thead.append(header); table.append(thead);
    const tbody = node('tbody');
    for (const p of paymentsResult.data) {
      const tr = node('tr');
      const paidFormation=candidateInscriptions.find(row=>row.id===p.inscription_id)?.formation;
      const paymentLabel=paidFormation?`${paymentTypeLabel(p.payment_type)} — ${paidFormation}`:paymentTypeLabel(p.payment_type);
      [safeDate(p.created_at), paymentLabel, formatCfa(p.amount), p.method || '—', paymentStatusLabel(p.status)].forEach(value => tr.append(node('td','',value)));
      tbody.append(tr);
    }
    table.append(tbody); paymentList.append(table);
  }

  // Documents protégés : la RLS et les règles Storage décident des documents visibles.
  const lessonsResult = await client.from('lessons').select('id,course_id,title,body_md,position,access_level').eq('is_published',true).order('position',{ascending:true}).limit(300);
  const lessonsByCourse = new Map();
  if (!lessonsResult.error) for (const lesson of (lessonsResult.data||[])) { const list=lessonsByCourse.get(lesson.course_id)||[];list.push(lesson);lessonsByCourse.set(lesson.course_id,list); }
  const courseBox = $('courseCatalog');
  if (courseBox) {
    courseBox.replaceChildren();
    if (coursesResult.error) courseBox.append(node('p','empty','Catalogue des cours indisponible.'));
    else if (!coursesResult.data?.length) courseBox.append(node('p','empty','Aucun cours publié et accessible pour le moment.'));
    else for (const course of coursesResult.data) { const item=node('article','item'); item.append(node('strong','',course.title)); item.append(node('p','small muted',`${course.subject||''} · ${course.formation||''}`)); if (course.description) item.append(node('p','small muted',course.description)); item.append(node('span','pill',course.access_level==='free'?'Gratuit':course.access_level==='partial'?'Accès partiel':'Accès complet requis')); const lessons=lessonsByCourse.get(course.id)||[]; for(const lesson of lessons){const lessonBox=node('section','lesson');lessonBox.append(node('h4','',lesson.title));const content=node('p','lesson-content',lesson.body_md);lessonBox.append(content);item.append(lessonBox);} if(lessonsResult.error)item.append(node('p','small muted','Les leçons attendent la migration du module pédagogique.'));courseBox.append(item); }
  }
  const docsBox = $('courseDocuments');
  docsBox.replaceChildren();
  const docsResult = await client.from('documents').select('id,title,description,storage_path,access_level,is_premium').order('created_at', { ascending: false }).limit(100);
  if (profile.access_mode === 'veille') {
    $('courseAccessStatus').textContent = 'Votre compte est en mode veille. Les téléchargements et contenus protégés sont suspendus.';
    docsBox.append(node('p','empty','Aucun document disponible en mode veille.'));
  } else if (docsResult.error) {
    $('courseAccessStatus').textContent = 'Les droits d’accès ne peuvent pas être vérifiés pour le moment.';
    docsBox.append(node('p','empty','Documents indisponibles. Contactez la Direction.'));
  } else if (!docsResult.data?.length) {
    $('courseAccessStatus').textContent = 'Aucun document accessible pour le niveau de règlement actuel.';
    docsBox.append(node('p','empty','Aucun document accessible pour le moment.'));
  } else {
    $('courseAccessStatus').textContent = 'Documents autorisés selon votre niveau de paiement confirmé.';
    for (const doc of docsResult.data) {
      const item = node('article','item');
      item.append(node('strong','',doc.title || 'Document de formation'));
      if (doc.description) item.append(node('p','small muted',doc.description));
      if (doc.is_premium) item.append(node('span','pill','Premium — accès individuel requis'));
      const link = node('a','', 'Ouvrir le document');
      link.href = '#';
      link.addEventListener('click', async (ev) => {
        ev.preventDefault();
        const docWindow = window.open('about:blank', '_blank');
        if (!docWindow) { status('dashboardStatus','Autorisez les fenêtres contextuelles pour ouvrir le document.','error'); return; }
        docWindow.opener = null;
        const { data, error } = await client.storage.from(premiumDocumentsBucket).createSignedUrl(doc.storage_path, 60);
        if (error || !data?.signedUrl) { docWindow.close(); status('dashboardStatus','Accès refusé ou lien indisponible. Vérifiez votre paiement auprès de la Direction.','error'); return; }
        docWindow.location.href = data.signedUrl;
      });
      item.append(link); docsBox.append(item);
    }
  }

  await loadCandidateAnnouncements();
  await loadCandidateSupportTickets();
  await loadCandidateVideos();
  await loadCandidateHomework();
  await loadCandidatePaymentAdjustments();
}

async function loadCandidateAnnouncements() {
  const box=$('announcementList');if(!box||!client)return;
  const now=new Date().toISOString();
  const result=await client.from('announcements').select('id,title,body,publish_at,expires_at').eq('is_published',true).lte('publish_at',now).or(`expires_at.is.null,expires_at.gt.${now}`).order('publish_at',{ascending:false}).limit(20);
  box.replaceChildren();
  if(result.error){box.append(node('p','empty','Annonces indisponibles : le module attend sa migration ou ses droits de lecture.'));return;}
  if(!result.data?.length){box.append(node('p','empty','Aucune annonce active pour le moment.'));return;}
  for(const announcement of result.data){const card=node('article','item');card.append(node('strong','',announcement.title));card.append(node('p','',announcement.body));card.append(node('small','muted',`Publié le ${safeDate(announcement.publish_at)}`));box.append(card);}
}

async function refreshSession() {
  if (!client) {
    status('loginStatus', 'Aucun environnement explicitement autorisé n’est configuré. Aucune connexion distante ne sera tentée.', 'error');
    return;
  }
  const { data, error } = await client.auth.getUser();
  if (error) return;
  if (data?.user) { if (data.user.email_confirmed_at) await activateConfirmedCandidate(data.user); await loadDashboard(data.user); }
}

function authErrorMessage(error) {
  const message=String(error?.message||'').toLowerCase();
  if(message.includes('already registered')||message.includes('already been registered')||message.includes('user already exists')) return 'Cette adresse e-mail possède déjà un compte. Connectez-vous ou utilisez « Mot de passe oublié ».';
  if(message.includes('password')&&(message.includes('least')||message.includes('short')||message.includes('weak'))) return 'Le mot de passe est trop court ou trop simple. Choisissez au moins 8 caractères.';
  if(message.includes('invalid login credentials')||message.includes('invalid_credentials')) return 'Adresse e-mail ou mot de passe incorrect.';
  if(message.includes('email not confirmed')||message.includes('email_not_confirmed')) return 'Votre adresse e-mail n’est pas encore confirmée. Ouvrez le message de confirmation ou demandez un nouvel envoi.';
  if(message.includes('rate limit')||message.includes('too many')) return 'Trop de tentatives. Patientez quelques minutes avant de recommencer.';
  if(message.includes('invalid email')) return 'L’adresse e-mail saisie n’est pas valide.';
  return 'Une erreur est survenue. Vérifiez les informations saisies puis réessayez.';
}
const emailRedirectUrl=()=>window.location.origin+window.location.pathname;
let pendingConfirmationEmail='';
if(client){
  ['signupName','signupEmail','signupPassword','signupPassword2','signupButton'].forEach(id=>{const el=$(id);if(el)el.disabled=false;});
}else{
  status('signupStatus','Connexion Supabase TEST non configurée. Le formulaire reste désactivé.', 'error');
}
document.querySelectorAll('[data-toggle-password]').forEach(button=>button.addEventListener('click',()=>{
  const field=$(button.dataset.togglePassword);if(!field)return;
  const visible=field.type==='password';field.type=visible?'text':'password';button.textContent=visible?'Masquer':'Afficher';
  button.setAttribute('aria-label',visible?'Masquer le mot de passe':'Afficher le mot de passe');
}));
$('signupForm').addEventListener('submit',async event=>{
  event.preventDefault();status('signupStatus');
  if(!client){status('signupStatus','Service de création de compte indisponible.','error');return;}
  const name=$('signupName').value.trim(),email=$('signupEmail').value.trim().toLowerCase();
  const password=$('signupPassword').value,confirm=$('signupPassword2').value;
  if(name.length<2||!/^\S+@\S+\.\S+$/.test(email)||password.length<8||password!==confirm){
    status('signupStatus','Vérifiez le nom, l’adresse e-mail et les deux mots de passe (8 caractères minimum et identiques).','error');return;
  }
  const button=$('signupButton');button.disabled=true;
  try{
    const {data,error}=await client.auth.signUp({email,password,options:{emailRedirectTo:emailRedirectUrl(),data:{full_name:name,display_name:name}}});
    if(error)throw error;
    pendingConfirmationEmail=email;
    $('signupPassword').value='';$('signupPassword2').value='';
    if(data.session?.user){$('resendConfirmationButton').classList.add('hidden');await activateConfirmedCandidate(data.session.user);await loadDashboard(data.session.user);}
    else{$('resendConfirmationButton').classList.remove('hidden');status('signupStatus','Compte créé. Consultez votre boîte e-mail et cliquez sur le lien de confirmation pour activer votre adresse. Vérifiez également les courriers indésirables.','ok');}
  }catch(error){status('signupStatus',authErrorMessage(error),'error');}
  finally{button.disabled=false;}
});
$('resendConfirmationButton').addEventListener('click',async()=>{
  if(!client||!pendingConfirmationEmail){status('signupStatus','Créez d’abord votre compte pour demander un nouvel e-mail.','error');return;}
  const button=$('resendConfirmationButton');button.disabled=true;
  try{const {error}=await client.auth.resend({type:'signup',email:pendingConfirmationEmail,options:{emailRedirectTo:emailRedirectUrl()}});if(error)throw error;status('signupStatus','Un nouvel e-mail de confirmation vient d’être demandé. Vérifiez votre boîte de réception et vos courriers indésirables.','ok');}
  catch(error){status('signupStatus',authErrorMessage(error),'error');}
  finally{button.disabled=false;}
});
$('emailOtpForm')?.addEventListener('submit',async event=>{
  event.preventDefault();
  status('emailOtpStatus');
  if(!client){status('emailOtpStatus','Service de confirmation indisponible.','error');return;}
  const email=$('emailOtpAddress').value.trim().toLowerCase();
  const token=$('emailOtpCode').value.trim();
  if(!/^\\S+@\\S+\\.\\S+$/.test(email)||!/^\\d{6}$/.test(token)){
    status('emailOtpStatus','Saisissez une adresse e-mail valide et le code à 6 chiffres.','error');return;
  }
  const button=$('emailOtpSubmit');button.disabled=true;
  try{
    const {data,error}=await client.auth.verifyOtp({email,token,type:'email'});
    if(error)throw error;
    $('emailOtpCode').value='';
    if(data?.user){
      status('emailOtpStatus','Adresse e-mail confirmée. Votre compte est activé.','ok');
      await loadDashboard(data.user);
    }else{
      status('emailOtpStatus','Code accepté, mais aucune session utilisateur n’a été retournée. Reconnectez-vous avec votre adresse et votre mot de passe.','ok');
    }
  }catch(error){
    status('emailOtpStatus',authErrorMessage(error),'error');
  }finally{button.disabled=false;}
});
$('loginForm').addEventListener('submit',async event=>{
  event.preventDefault();status('loginStatus');
  if(!client){status('loginStatus','Service de connexion indisponible.','error');return;}
  const email=$('loginEmail').value.trim().toLowerCase(),password=$('loginPassword').value;
  const button=$('loginButton');button.disabled=true;
  try{const {data,error}=await client.auth.signInWithPassword({email,password});if(error||!data?.user)throw error||new Error('Connexion refusée');$('loginPassword').value='';if(data.user.email_confirmed_at)await activateConfirmedCandidate(data.user);await loadDashboard(data.user);}
  catch(error){status('loginStatus',authErrorMessage(error),'error');}
  finally{button.disabled=false;}
});
$('forgotPasswordButton').addEventListener('click',async()=>{
  if(!client){status('forgotPasswordStatus','Service de récupération indisponible.','error');return;}
  const email=$('loginEmail').value.trim().toLowerCase();
  if(!/^\S+@\S+\.\S+$/.test(email)){status('forgotPasswordStatus','Saisissez d’abord votre adresse e-mail dans le champ de connexion.','error');return;}
  const button=$('forgotPasswordButton');button.disabled=true;
  try{const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:emailRedirectUrl()});if(error)throw error;status('forgotPasswordStatus','Si un compte correspond à cette adresse, un lien de réinitialisation sera envoyé. Vérifiez aussi vos courriers indésirables.','ok');}
  catch(error){status('forgotPasswordStatus',authErrorMessage(error),'error');}
  finally{button.disabled=false;}
});
$('passwordRecoveryForm').addEventListener('submit',async event=>{
  event.preventDefault();status('passwordRecoveryStatus');
  const password=$('newPassword').value,confirm=$('newPasswordConfirm').value;
  if(password.length<8||password!==confirm){status('passwordRecoveryStatus','Les deux mots de passe doivent être identiques et contenir au moins 8 caractères.','error');return;}
  const button=$('passwordRecoverySubmit');button.disabled=true;
  try{const {error}=await client.auth.updateUser({password});if(error)throw error;$('newPassword').value='';$('newPasswordConfirm').value='';$('passwordRecoveryPanel').classList.add('hidden');history.replaceState({},document.title,window.location.pathname);status('loginStatus','Votre mot de passe a été modifié. Vous pouvez vous connecter.','ok');}
  catch(error){status('passwordRecoveryStatus',authErrorMessage(error),'error');}
  finally{button.disabled=false;}
});
$('logoutButton').addEventListener('click',async()=>{
  const {error}=await client.auth.signOut();if(error){status('dashboardStatus','La déconnexion n’a pas abouti.','error');return;}
  currentUser=null;showDashboard(false);status('loginStatus','Vous êtes déconnecté.','ok');
});
async function loadCandidateServiceRequests() {
  const select=$('manualServiceRequest');select.replaceChildren(new Option('Chargement…',''));
  candidateServiceRequests=[];
  const {data}=await client.auth.getSession();
  const response=await edgeFetch('candidate-list-service-requests',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.ok){select.replaceChildren(new Option('Demandes indisponibles',''));return;}
  candidateServiceRequests=result.requests||[];
  renderCandidateServiceHistory();
  const payable=candidateServiceRequests.filter(r=>['pending','rejected'].includes(r.payment_status)&&['received','in_review'].includes(r.request_status));
  if(!payable.length){select.replaceChildren(new Option('Aucune demande en attente',''));return;}
  select.replaceChildren(new Option('Sélectionner une demande',''));
  for(const request of payable){
    const serviceName={registration:'Inscription',plan_cadenas:'PLAN-CADENAS',moteur_urgence:'Moteur d’urgence',coffre_fort:'Coffre-fort Premium',premium_guide:'Guide Premium'}[request.service_type]||request.service_type;
    const suffix=request.payment_status==='rejected'?' — paiement rejeté, nouvelle déclaration possible':'';
    const option=new Option(`${serviceName} — ${formatCfa(request.expected_amount)} — ${request.reference}${suffix}`,request.id);
    option.dataset.serviceType=request.service_type;select.append(option);
  }
  updateManualServiceRequestVisibility();
}



async function loadCandidateDiagnostics(){
 const box=$('candidateServiceHistory');if(!box||!client||!currentUser)return;const {data,error}=await client.from('diagnostic_requests').select('id,reference,payment_status,request_status,admin_note,deliverable_status,deliverable_note,delivered_at,created_at').eq('user_id',currentUser.id).order('created_at',{ascending:false}).limit(50);if(error){box.append(node('p','small muted','Historique Auscultation indisponible pour le moment.'));return;}candidateDiagnosticRequests=data||[];
 if(candidateDiagnosticRequests.length){box.append(node('h4','','Auscultations'));for(const request of candidateDiagnosticRequests){const card=node('article','item');card.append(node('strong','',`Auscultation — ${request.reference||'Demande'}`));card.append(node('p','small muted',`Paiement : ${request.payment_status} · Demande : ${request.request_status}`));if(request.admin_note)card.append(node('p','small muted',`Suivi : ${request.admin_note}`));if(request.deliverable_status==='delivered')card.append(node('p','small',`Livrable remis : ${request.deliverable_note||'rapport remis'} · ${safeDate(request.delivered_at)}`));else card.append(node('p','small muted',`Livrable : ${request.deliverable_status||'non commencé'}`));box.append(card);}}
}

function renderCandidateServiceHistory(){
 const box=$('candidateServiceHistory');if(!box)return;box.replaceChildren();
 if(!candidateServiceRequests.length){box.append(node('p','empty','Aucun service demandé pour le moment.'));return;}
 const labels={registration:'Inscription',diagnostic:'Auscultation',plan_cadenas:'PLAN-CADENAS',premium_guide:'Guide Premium',moteur_urgence:'Moteur d’urgence',coffre_fort:'Coffre-fort Premium'};
 for(const request of candidateServiceRequests){const card=node('article','item');card.append(node('strong','',`${labels[request.service_type]||request.service_type} — ${request.reference}`));card.append(node('p','small muted',`Dossier : ${request.request_status} · Paiement : ${request.payment_status}`));if(request.deliverable_status==='delivered'){card.append(node('p','small',`Livrable remis : ${request.deliverable_note||'document remis'} · ${safeDate(request.delivered_at)}`));}else card.append(node('p','small muted',`Suivi du livrable : ${request.deliverable_status||'non commencé'}`));box.append(card);}
}

function updateManualInscriptionVisibility() {
  const wrap=$('manualInscriptionWrap');const select=$('manualInscription');
  const required=['inscription','scolarite'].includes(manualService.value);wrap.classList.toggle('hidden',!required);select.required=required;
  if(!required){selectedInscriptionId=null;return;}
  const previous=select.value;
  const eligible=candidateInscriptions.filter(row=>manualService.value==='scolarite'?row.status==='approved':['pending','approved'].includes(row.status));
  select.replaceChildren();
  if(!eligible.length){select.append(new Option('Aucune inscription éligible',''));selectedInscriptionId=null;if(manualService.value==='scolarite')status('manualPaymentStatus','La scolarité ne peut être réglée qu’après approbation du dossier.','error');return;}
  select.append(new Option('Sélectionner une inscription',''));
  for(const row of eligible)select.append(new Option(`${row.formation} — ${row.status}`,row.id));
  if(eligible.some(row=>row.id===previous))select.value=previous;
  selectedInscriptionId=select.value||null;
  updateManualAmountOptions();
}
$('manualInscription').addEventListener('change',()=>{selectedInscriptionId=$('manualInscription').value||null;updateManualAmountOptions();});

function updateManualAmountOptions(){
  if(manualService.value!=='scolarite')return;
  const amountSelect=$('manualAmount');const row=candidateInscriptions.find(item=>item.id===selectedInscriptionId);amountSelect.replaceChildren();
  if(!row||row.status!=='approved'||!Number.isSafeInteger(Number(row.tuition_due))||Number(row.tuition_due)<=0){amountSelect.append(new Option('Scolarité à fixer après approbation',''));amountSelect.disabled=true;return;}
  const paid=candidatePayments.filter(p=>p.inscription_id===row.id&&p.payment_type==='tuition'&&p.status==='confirmed').reduce((sum,p)=>sum+Number(p.amount||0),0);
  const due=Number(row.tuition_due);const remaining=due-paid;
  if(remaining<=0){amountSelect.append(new Option('Scolarité entièrement réglée',''));amountSelect.disabled=true;return;}
  amountSelect.disabled=false;amountSelect.append(new Option('Choisir le montant',''));
  const amounts=paid===0?[Math.ceil(due/2),due]:[remaining];
  for(const amount of [...new Set(amounts)])amountSelect.append(new Option(`${formatCfa(amount)}${amount===due?' — paiement complet':' — paiement partiel ou solde'}`,String(amount)));
}

function updateManualServiceRequestVisibility() {
  const requiredType=serviceRequestTypes[manualService.value];
  const wrap=$('manualServiceRequestWrap');const select=$('manualServiceRequest');
  wrap.classList.toggle('hidden',!requiredType);select.required=Boolean(requiredType);
  if(!requiredType){serviceRequestId=null;return;}
  const available=candidateServiceRequests.filter(r=>r.service_type===requiredType&&['pending','rejected'].includes(r.payment_status)&&['received','in_review'].includes(r.request_status));
  const previous=select.value;
  select.replaceChildren();
  if(!available.length){select.append(new Option('Aucune demande en attente pour ce service',''));status('manualPaymentStatus','Déposez d’abord une demande pour ce service depuis la vitrine.','error');}
  else {
    select.append(new Option('Sélectionner une demande',''));
    for(const request of available)select.append(new Option(`${request.reference} — ${formatCfa(request.expected_amount)}`,request.id));
    if(available.some(r=>r.id===previous))select.value=previous;
  }
  serviceRequestId=select.value||null;
}
$('manualServiceRequest').addEventListener('change',()=>{serviceRequestId=$('manualServiceRequest').value||null;});

$('diagnosticRequestForm').addEventListener('submit', async (event) => {
  event.preventDefault(); status('diagnosticRequestStatus');
  if (!client || !currentUser) { status('diagnosticRequestStatus','Connectez-vous à votre compte candidat.','error'); return; }
  const { data: sessionData } = await client.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) { status('diagnosticRequestStatus','Session expirée. Reconnectez-vous.','error'); return; }
  const button = $('diagnosticRequestButton'); button.disabled = true;
  try {
    const response = await edgeFetch('submit-diagnostic', { method:'POST', headers:{'Content-Type':'application/json',Authorization:`Bearer ${accessToken}`}, body:JSON.stringify({ full_name:$('diagnosticFullName').value, diploma:$('diagnosticDiploma').value, phone:$('diagnosticPhone').value.trim()||null, target_exam:$('diagnosticTargetExam').value, priority:$('diagnosticPriority').value, details:$('diagnosticDetails').value, lead_source:$('diagnosticLeadSource')?.value||'SITE_WEB', utm_source:new URLSearchParams(location.search).get('utm_source')||'', utm_medium:new URLSearchParams(location.search).get('utm_medium')||'', utm_campaign:new URLSearchParams(location.search).get('utm_campaign')||'', campaign_code:new URLSearchParams(location.search).get('campaign')||'' }) });
    const result = await response.json().catch(()=>({}));
    if (!response.ok || !result.ok) throw new Error(result.error || 'Demande non enregistrée.');
    diagnosticRequestId = result.diagnostic_request_id;
    const option = $('manualService').querySelector('option[value="auscultation"]'); option.disabled = false; option.textContent = 'Auscultation — 1 000 F CFA (demande créée)';
    $('manualService').value = 'auscultation';
    status('diagnosticRequestStatus',`Demande enregistrée : ${result.reference}. Vous pouvez déclarer le paiement de 1 000 F CFA ci-dessous.`, 'ok');
  } catch (error) { status('diagnosticRequestStatus',error.message || 'Demande indisponible.','error'); }
  finally { button.disabled = false; }
});

const manualService = $('manualService');
manualService.addEventListener('change', () => {
  $('manualAmountWrap').classList.toggle('hidden', manualService.value !== 'scolarite');
  if (manualService.value === 'auscultation' && !diagnosticRequestId) {
    manualService.value = 'inscription';
    status('manualPaymentStatus','Créez d’abord une demande d’Auscultation.','error');
  }
  updateManualServiceRequestVisibility();
  updateManualInscriptionVisibility();
});
$('manualPaymentForm').addEventListener('submit', async (event) => {
  event.preventDefault(); status('manualPaymentStatus');
  if (!client || !currentUser) { status('manualPaymentStatus','Connectez-vous à votre compte candidat.','error'); return; }
  if (serviceRequestTypes[manualService.value] && !serviceRequestId) { status('manualPaymentStatus','Sélectionnez la demande de service à régler.','error'); return; }
  if (['inscription','scolarite'].includes(manualService.value) && !selectedInscriptionId) { status('manualPaymentStatus','Sélectionnez l’inscription concernée par ce paiement.','error'); return; }
  const file = $('manualProof').files?.[0];
  if (!file) { status('manualPaymentStatus','Joignez le justificatif de paiement.','error'); return; }
  const allowed = ['application/pdf','image/png','image/jpeg'];
  if (!allowed.includes(file.type) || file.size > 5 * 1024 * 1024) { status('manualPaymentStatus','Format refusé : PDF, PNG ou JPEG de 5 Mo maximum.','error'); return; }
  const button = $('manualPaymentButton'); button.disabled = true; button.textContent = 'Transmission…';
  let uploadedPath = '';
  try {
    const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg';
    uploadedPath = `${currentUser.id}/${crypto.randomUUID()}.${ext}`;
    const upload = await client.storage.from(paymentProofBucket).upload(uploadedPath, file, { upsert: false, contentType: file.type });
    if (upload.error) throw new Error('UPLOAD_FAILED');
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    if (sessionError || !accessToken) throw new Error('Votre session a expiré. Reconnectez-vous puis transmettez à nouveau votre justificatif.');
    const response = await edgeFetch('submit-manual-payment', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ service_code: manualService.value, amount: manualService.value === 'scolarite' ? Number($('manualAmount').value) : undefined, method: $('manualMethod').value, reference: $('manualReference').value.trim(), proof_path: uploadedPath, ...(manualService.value === 'auscultation' ? { diagnostic_request_id: diagnosticRequestId } : {}), ...(serviceRequestTypes[manualService.value] ? { service_request_id: serviceRequestId } : {}), ...(['inscription','scolarite'].includes(manualService.value) ? { inscription_id: selectedInscriptionId } : {}) })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(result.error || 'SUBMISSION_FAILED');
    status('manualPaymentStatus', `Justificatif transmis. Référence LS-PSYCHOPEDA : ${result.payment.reference}. En attente de validation administrative.`, 'ok');
    $('manualPaymentForm').reset(); $('manualAmountWrap').classList.remove('hidden');
    await loadDashboard(currentUser);
    await loadCandidateServiceRequests();
    manualService.dispatchEvent(new Event('change'));
  } catch (error) {
    status('manualPaymentStatus', error.message === 'UPLOAD_FAILED' ? 'Échec du dépôt du justificatif. Vérifiez le stockage privé et réessayez.' : (error.message || 'Transmission impossible.'), 'error');
  } finally { button.disabled = false; button.textContent = 'Transmettre mon paiement'; }
});

async function loadAdminPayments() {
  if (!client || !currentUser) return;
  const box = $('adminPaymentList'); box.replaceChildren(node('p','empty','Chargement des paiements en attente…'));
  const { data } = await client.auth.getSession();
  const response = await edgeFetch('admin-list-payments', { headers: { Authorization: `Bearer ${data.session?.access_token || ''}` } });
  const result = await response.json().catch(() => ({}));
  box.replaceChildren();
  if (!response.ok || !result.ok) { box.append(node('p','empty',result.error || 'Accès administrateur refusé.')); return; }
  if (!result.payments.length) { box.append(node('p','empty','Aucun paiement en attente.')); return; }
  for (const payment of result.payments) {
    const card = node('article','item');
    card.append(node('strong','',`${payment.candidate_name || 'Candidat'} — ${formatCfa(payment.amount)}`));
    card.append(node('p','small muted',`${payment.service_label || payment.payment_type} · ${payment.method} · Référence : ${payment.reference || '—'}`));
    if(payment.formation)card.append(node('p','small muted',`Formation : ${payment.formation} · Inscription : ${payment.inscription_status||'—'}`));
    if(payment.diagnostic_request){const d=payment.diagnostic_request;card.append(node('p','small muted',`Auscultation ${d.reference||''} · ${d.target_exam||''} · Priorité : ${d.priority||''}`));if(d.details)card.append(node('p','small muted',`Précisions : ${d.details}`));}
    card.append(node('p','small muted',`Téléphone : ${payment.candidate_phone || '—'} · Reçu : ${safeDate(payment.submitted_at)}`));
    if (payment.proof_path) {
      const proof = node('button','btn ghost','Consulter le justificatif'); proof.type='button';
      proof.addEventListener('click', async () => {
        const proofWindow = window.open('about:blank', '_blank');
        if (!proofWindow) { status('adminPaymentStatus','Autorisez les fenêtres contextuelles pour consulter le justificatif.','error'); return; }
        proofWindow.opener = null;
        const { data: signed, error } = await client.storage.from(paymentProofBucket).createSignedUrl(payment.proof_path, 60);
        if (error || !signed?.signedUrl) { proofWindow.close(); status('adminPaymentStatus','Impossible d’ouvrir le justificatif. Vérifiez les droits Storage.','error'); return; }
        proofWindow.location.href = signed.signedUrl;
      }); card.append(proof);
    }
    const actions = node('div','actions');
    for (const decision of ['confirmed','rejected']) {
      const b = node('button', decision === 'confirmed' ? 'btn' : 'btn ghost', decision === 'confirmed' ? 'Valider le paiement' : 'Rejeter'); b.type='button';
      b.addEventListener('click', async () => {
        const reason = decision === 'rejected' ? (window.prompt('Motif du rejet (obligatoire) :') || '').trim() : '';
        if (decision === 'rejected' && !reason) return;
        b.disabled = true;
        const { data: session } = await client.auth.getSession();
        const r = await edgeFetch('admin-verify-payment', { method:'POST', headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.session?.access_token || ''}`}, body:JSON.stringify({payment_id:payment.id,decision,reason}) });
        const out = await r.json().catch(()=>({}));
        if (!r.ok || !out.ok) { status('adminPaymentStatus',out.error || 'Décision non enregistrée.','error'); b.disabled=false; return; }
        status('adminPaymentStatus',decision === 'confirmed' ? 'Paiement confirmé. Les droits sont recalculés par la base.' : 'Paiement rejeté.','ok');
        await loadAdminPayments();
      }); actions.append(b);
    }
    card.append(actions); box.append(card);
  }
}
async function loadAdminServiceRequests() {
  if (!client || !currentUser) return;
  const box = $('adminServiceRequestList'); box.replaceChildren(node('p','empty','Chargement des demandes…'));
  const { data } = await client.auth.getSession();
  const response = await edgeFetch('admin-list-service-requests', { headers:{ Authorization:`Bearer ${data.session?.access_token || ''}` } });
  const result = await response.json().catch(()=>({}));
  box.replaceChildren();
  if (!response.ok || !result.ok) { box.append(node('p','empty',result.error || 'Accès administrateur refusé.')); return; }
  if (!result.requests?.length) { box.append(node('p','empty','Aucune demande enregistrée.')); return; }
  const labels = { registration:'Inscription', diagnostic:'Auscultation', plan_cadenas:'PLAN-CADENAS', premium_guide:'Guide Premium', moteur_urgence:'Moteur d’urgence', coffre_fort:'Coffre-fort Premium' };
  for (const request of result.requests) {
    const card=node('article','item');
    card.append(node('strong','',`${request.full_name} — ${labels[request.service_type] || request.service_type}`));
    card.append(node('p','small muted',`${request.reference} · ${request.phone} · ${formatCfa(request.expected_amount)}`));
    card.append(node('p','small muted',`${request.pathway || 'Parcours non précisé'} · ${request.target_exam || 'Concours non précisé'} · ${safeDate(request.created_at)}`));
    card.append(node('span','pill',`Dossier : ${request.request_status} · Paiement : ${request.payment_status}`));
    if (request.details?.message) card.append(node('p','small muted',request.details.message));
    if (request.deliverable_status === 'delivered') card.append(node('p','small',`Livrable remis : ${request.deliverable_note || 'document remis'} · ${safeDate(request.delivered_at)}`));
    if (request.details?.payment_rejection_reason) card.append(node('p','small muted',`Motif du rejet du paiement : ${request.details.payment_rejection_reason}`));
    if (!['completed','cancelled'].includes(request.request_status)) {
      const actions=node('div','actions');
      for (const [nextStatus,label] of [['in_review','Prendre en charge'],['completed','Clôturer'],['cancelled','Annuler']]) {
        if (nextStatus===request.request_status) continue;
        const action=node('button','btn ghost',label); action.type='button';
        action.addEventListener('click',async()=>{
          action.disabled=true;
          let deliverableNote='';
          if(nextStatus==='completed'){deliverableNote=window.prompt('Décrivez le livrable effectivement remis au candidat (minimum 5 caractères) :')||'';if(deliverableNote.trim().length<5){action.disabled=false;return;}}
          const {data:session}=await client.auth.getSession();
          const r=await edgeFetch('admin-update-service-request',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.session?.access_token||''}`},body:JSON.stringify({request_id:request.id,request_status:nextStatus,deliverable_note:deliverableNote})});
          const out=await r.json().catch(()=>({}));
          if(!r.ok||!out.ok){status('adminPaymentStatus',out.error||'Mise à jour indisponible. Vérifiez que la migration locale a été appliquée en TEST.','error');action.disabled=false;return;}
          status('adminPaymentStatus',nextStatus==='completed'?'Demande clôturée après enregistrement du livrable remis.':'Statut de la demande mis à jour.','ok'); await loadAdminServiceRequests();
        }); actions.append(action);
      }
      card.append(actions);
    }
    box.append(card);
  }
}
async function loadAdminDiagnosticRequests(){
  if(!client||!currentUser)return;const box=$('adminDiagnosticRequests');box.replaceChildren(node('p','empty','Chargement des demandes…'));const {data}=await client.auth.getSession();const response=await edgeFetch('admin-list-diagnostic-requests',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});const result=await response.json().catch(()=>({}));box.replaceChildren();if(!response.ok||!result.ok){box.append(node('p','empty',result.error||'File d’Auscultation indisponible.'));return;}if(!result.requests?.length){box.append(node('p','empty','Aucune demande d’Auscultation.'));return;}
  for(const request of result.requests){const card=node('article','item');card.append(node('strong','',`${request.full_name} — ${request.reference}`));card.append(node('p','small muted',`${request.target_exam} · ${request.diploma} · ${request.phone}`));card.append(node('p','small muted',`Priorité : ${request.priority} · Paiement : ${request.payment_status} · Demande : ${request.request_status} · ${formatCfa(request.service_amount)}`));if(request.details)card.append(node('p','',request.details));if(request.payment_rejection_reason)card.append(node('p','small muted',`Rejet paiement : ${request.payment_rejection_reason}`));if(request.admin_note)card.append(node('p','small muted',`Note admin : ${request.admin_note}`));const statusSelect=document.createElement('select');for(const [value,label] of [['received','Reçue'],['in_review','En traitement'],['completed','Terminée'],['cancelled','Annulée']])statusSelect.append(new Option(label,value));statusSelect.value=request.request_status;const note=document.createElement('textarea');note.rows=2;note.maxLength=1000;note.placeholder='Note administrative / suivi';note.value=request.admin_note||'';const save=node('button','btn ghost','Enregistrer le suivi');save.type='button';save.addEventListener('click',async()=>{save.disabled=true;let deliverableNote='';if(statusSelect.value==='completed'){deliverableNote=window.prompt('Décrivez le livrable Auscultation effectivement remis au candidat :')||'';if(deliverableNote.trim().length<5){save.disabled=false;return;}}const {data:session}=await client.auth.getSession();const r=await edgeFetch('admin-update-diagnostic-request',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.session?.access_token||''}`},body:JSON.stringify({diagnostic_request_id:request.id,request_status:statusSelect.value,admin_note:note.value,deliverable_note:deliverableNote})});const out=await r.json().catch(()=>({}));if(!r.ok||!out.ok){status('adminPaymentStatus',out.error||'Mise à jour impossible.','error');save.disabled=false;return;}status('adminPaymentStatus',statusSelect.value==='completed'?'Auscultation clôturée après remise du livrable.':'Suivi d’Auscultation mis à jour.','ok');await loadAdminDiagnosticRequests();});card.append(statusSelect,note,save);box.append(card);}
}

async function loadAdminInscriptions() {
  if (!client || !currentUser) return;
  const box=$('adminInscriptionList'); box.replaceChildren(node('p','empty','Chargement des inscriptions…'));
  const {data}=await client.auth.getSession();
  const response=await edgeFetch('admin-list-inscriptions',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});
  const result=await response.json().catch(()=>({})); box.replaceChildren();
  if(!response.ok||!result.ok){box.append(node('p','empty',result.error||'Accès administrateur refusé.'));return;}
  if(!result.inscriptions?.length){box.append(node('p','empty','Aucune inscription candidate enregistrée.'));return;}
  for(const inscription of result.inscriptions){
    const card=node('article','item');
    card.append(node('strong','',`${inscription.candidate_name} — ${inscription.formation}`));
    card.append(node('p','small muted',`${inscription.candidate_phone||'Téléphone non renseigné'} · ${safeDate(inscription.created_at)}`));
    card.append(node('span','pill',`Statut : ${inscription.status}`));
    if(inscription.admin_note)card.append(node('p','small muted',`Note : ${inscription.admin_note}`));
    const tuitionLabel=node('label','small muted','Scolarité totale due (F CFA)');
    const tuitionInput=document.createElement('input');tuitionInput.type='number';tuitionInput.min='1';tuitionInput.step='1';tuitionInput.value=inscription.tuition_due||'';tuitionInput.placeholder='Ex. 20000 pour CAP Instituteur';
    const feeLabel=node('label','small muted','Frais d’inscription (F CFA)');
    const feeInput=document.createElement('input');feeInput.type='number';feeInput.min='0';feeInput.step='1';feeInput.value=inscription.registration_fee??2000;
    card.append(tuitionLabel,tuitionInput,feeLabel,feeInput);
    const actions=node('div','actions');
    for(const [nextStatus,label] of [['approved','Approuver'],['rejected','Rejeter']]){
      if(inscription.status===nextStatus)continue;
      const action=node('button',nextStatus==='approved'?'btn':'btn ghost',label);action.type='button';
      action.addEventListener('click',async()=>{
        const tuitionDue=tuitionInput.value===''?null:Number(tuitionInput.value);const registrationFee=feeInput.value===''?null:Number(feeInput.value);
        if(nextStatus==='approved'&&(!Number.isSafeInteger(tuitionDue)||tuitionDue<=0||!Number.isSafeInteger(registrationFee)||registrationFee<0)){status('adminPaymentStatus','Fixez d’abord la scolarité due et les frais d’inscription pour cette formation.','error');return;}
        const note=window.prompt('Note administrative (facultative) :')||''; action.disabled=true;
        const {data:session}=await client.auth.getSession();
        const r=await edgeFetch('admin-update-inscription',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.session?.access_token||''}`},body:JSON.stringify({inscription_id:inscription.id,status:nextStatus,note,tuition_due:tuitionDue,registration_fee:registrationFee})});
        const out=await r.json().catch(()=>({}));
        if(!r.ok||!out.ok){status('adminPaymentStatus',out.error||'Décision indisponible. Vérifiez la migration locale en TEST.','error');action.disabled=false;return;}
        status('adminPaymentStatus',nextStatus==='approved'?'Inscription approuvée avec frais de formation définis. Les droits restent soumis aux paiements confirmés.':'Inscription rejetée.','ok');await loadAdminInscriptions();
      });actions.append(action);
    }
    card.append(actions);box.append(card);
  }
}
async function loadAdminDocuments() {
  const box=$('adminDocumentList');box.replaceChildren(node('p','empty','Chargement des documents…'));
  const {data,error}=await client.from('documents').select('id,title,description,storage_path,is_premium,access_level,course_id').order('created_at',{ascending:false}).limit(200);
  box.replaceChildren();
  if(error){box.append(node('p','empty','Bibliothèque indisponible. Vérifiez la migration RLS et Storage.'));return;}
  if(!data?.length){box.append(node('p','empty','Aucun document enregistré.'));return;}
  for(const doc of data){const card=node('article','item');card.append(node('strong','',doc.title));card.append(node('p','small muted',`${doc.is_premium?'Premium':doc.access_level} · ${doc.course_id?'Rattaché à un cours':'Document général'}`));if(doc.description)card.append(node('p','small muted',doc.description));const linkSelect=document.createElement('select');linkSelect.append(new Option('Document général',''));for(const option of $('documentCourse').options){if(option.value)linkSelect.append(new Option(option.textContent,option.value));}linkSelect.value=doc.course_id||'';const assign=node('button','btn ghost','Enregistrer le rattachement');assign.type='button';assign.addEventListener('click',async()=>{assign.disabled=true;const updated=await client.from('documents').update({course_id:linkSelect.value||null}).eq('id',doc.id);if(updated.error){status('adminPaymentStatus','Rattachement impossible. Vérifiez la migration RLS.','error');assign.disabled=false;return;}status('adminPaymentStatus','Document rattaché au cours sélectionné.','ok');await loadAdminDocuments();});card.append(node('label','small muted','Rattacher à un cours'),linkSelect,assign);box.append(card);}
}
$('adminDocumentForm').addEventListener('submit',async(event)=>{
  event.preventDefault();const button=$('documentUploadButton');const file=$('documentFile').files?.[0];
  if(!file){status('adminPaymentStatus','Sélectionnez un fichier.','error');return;}
  if(file.size>20*1024*1024||!['application/pdf','image/jpeg','image/png'].includes(file.type)){status('adminPaymentStatus','Fichier non autorisé : PDF/JPG/PNG, 20 Mo maximum.','error');return;}
  const courseId=$('documentCourse').value||null;const accessLevel=$('documentAccessLevel').value;const premium=$('documentPremium').checked;
  if(!premium&&accessLevel!=='free'&&!courseId){status('adminPaymentStatus','Associez ce document à un cours pour appliquer les droits par formation.','error');return;}
  button.disabled=true;let path=null;
  try{
    const extension=file.type==='application/pdf'?'pdf':file.type==='image/png'?'png':'jpg';path=`${currentUser.id}/${crypto.randomUUID()}.${extension}`;
    const uploaded=await client.storage.from(premiumDocumentsBucket).upload(path,file,{contentType:file.type,upsert:false});if(uploaded.error)throw uploaded.error;
    const inserted=await client.from('documents').insert({title:$('documentTitle').value.trim(),description:$('documentDescription').value.trim()||null,storage_path:path,is_premium:premium,access_level:accessLevel,course_id:courseId}).select('id').single();
    if(inserted.error){await client.storage.from(premiumDocumentsBucket).remove([path]);throw inserted.error;}
    status('adminPaymentStatus','Document téléversé et enregistré. Les candidats ne le verront que si leurs droits RLS le permettent.','ok');$('adminDocumentForm').reset();await loadAdminDocuments();
  }catch(error){status('adminPaymentStatus',error.message||'Téléversement impossible. Vérifiez les droits Storage.','error');}
  finally{button.disabled=false;}
});

async function loadAdminDailyExercises() {
  if(!client||!currentUser)return;
  const box=$('adminExerciseList');box.replaceChildren(node('p','empty','Chargement des exercices…'));
  const {data}=await client.auth.getSession();
  const response=await edgeFetch('admin-list-daily-exercises',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});
  const result=await response.json().catch(()=>({}));box.replaceChildren();
  if(!response.ok||!result.ok){box.append(node('p','empty',result.error||'Module des exercices indisponible.'));return;}
  if(!result.exercises?.length){box.append(node('p','empty','Aucun QCM enregistré.'));return;}
  for(const exercise of result.exercises){const card=node('article','item');card.append(node('strong','',`${exercise.subject.toUpperCase()} — ${exercise.title}`));card.append(node('p','small muted',`${exercise.exercise_date} · ${exercise.is_published?'Publié':'Brouillon à valider'}`));card.append(node('p','',exercise.question));card.append(node('p','small muted',`Bonne réponse : ${['A','B','C','D'][exercise.answer_index]} — ${exercise.options[exercise.answer_index]}`));card.append(node('p','small muted',exercise.explanation));const editExercise=node('button','btn ghost','Modifier le QCM');editExercise.type='button';editExercise.addEventListener('click',()=>{editingExerciseId=exercise.id;$('exerciseDate').value=exercise.exercise_date;$('exerciseSubject').value=exercise.subject;$('exerciseTitle').value=exercise.title;$('exerciseQuestion').value=exercise.question;exercise.options.forEach((value,index)=>$(`exerciseOption${index}`).value=value);$('exerciseAnswerIndex').value=String(exercise.answer_index);$('exerciseExplanation').value=exercise.explanation;$('exercisePublish').checked=exercise.is_published;$('exerciseSaveButton').textContent='Mettre à jour le QCM';$('adminExerciseForm').scrollIntoView({behavior:'smooth',block:'center'});});card.append(editExercise);const toggle=node('button',exercise.is_published?'btn ghost':'btn',exercise.is_published?'Dépublier':'Publier après vérification');toggle.type='button';toggle.addEventListener('click',async()=>{toggle.disabled=true;try{const {data}=await client.auth.getSession();const response=await edgeFetch('admin-upsert-daily-exercise',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token||''}`},body:JSON.stringify({id:exercise.id,exercise_date:exercise.exercise_date,subject:exercise.subject,title:exercise.title,question:exercise.question,options:exercise.options,answer_index:exercise.answer_index,explanation:exercise.explanation,position:exercise.position,is_published:!exercise.is_published})});const updated=await response.json().catch(()=>({}));if(!response.ok||!updated.ok)throw new Error(updated.error||'Publication impossible.');status('adminPaymentStatus',exercise.is_published?'QCM dépublié.':'QCM publié après validation.','ok');await loadAdminDailyExercises();}catch(error){status('adminPaymentStatus',error.message||'Publication impossible.','error');toggle.disabled=false;}});card.append(toggle);box.append(card);}
}
$('adminExerciseForm').addEventListener('submit',async(event)=>{
  event.preventDefault();const button=$('exerciseSaveButton');button.disabled=true;
  try{const {data}=await client.auth.getSession();const subject=$('exerciseSubject').value;const date=$('exerciseDate').value;const id=editingExerciseId||`${date.replaceAll('-','')}-${subject}-${Date.now().toString(36)}`;const response=await edgeFetch('admin-upsert-daily-exercise',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token||''}`},body:JSON.stringify({id,exercise_date:date,subject,title:$('exerciseTitle').value,question:$('exerciseQuestion').value,options:[0,1,2,3].map(i=>$(`exerciseOption${i}`).value),answer_index:Number($('exerciseAnswerIndex').value),explanation:$('exerciseExplanation').value,is_published:$('exercisePublish').checked})});const result=await response.json().catch(()=>({}));if(!response.ok||!result.ok)throw new Error(result.error||'QCM non enregistré.');status('adminPaymentStatus',$('exercisePublish').checked?'QCM publié.':'QCM enregistré en brouillon.','ok');$('adminExerciseForm').reset();editingExerciseId=null;$('exerciseSaveButton').textContent='Enregistrer le QCM';$('exerciseDate').value=new Date().toISOString().slice(0,10);await loadAdminDailyExercises();}catch(error){status('adminPaymentStatus',error.message||'QCM non enregistré.','error');}finally{button.disabled=false;}
});
$('refreshAdminExercises').addEventListener('click',loadAdminDailyExercises);
$('exerciseDate').value=new Date().toISOString().slice(0,10);

async function loadAdminCourses() {
  if(!client||!currentUser)return;
  const box=$('adminCourseList');box.replaceChildren(node('p','empty','Chargement des cours et leçons…'));
  const {data}=await client.auth.getSession();
  const response=await edgeFetch('admin-list-courses',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});
  const result=await response.json().catch(()=>({}));box.replaceChildren();
  if(!response.ok||!result.ok){box.append(node('p','empty',result.error||'Module de cours indisponible.'));return;}
  const select=$('lessonCourse');select.replaceChildren(new Option('Sélectionner un cours',''));const documentCourse=$('documentCourse');documentCourse.replaceChildren(new Option('Document général',''));
  if(!result.courses?.length){box.append(node('p','empty','Aucun cours créé.'));await loadAdminDocuments();return;}
  for(const course of result.courses){select.append(new Option(course.title,course.id));documentCourse.append(new Option(`${course.formation} — ${course.title}`,course.id));const card=node('article','item');card.append(node('strong','',course.title));card.append(node('p','small muted',`${course.subject} · ${course.formation} · ${course.access_level} · ${course.is_published?'Publié':'Brouillon'}`));const edit=node('button','btn ghost','Modifier le cours');edit.type='button';edit.addEventListener('click',()=>{editingCourseId=course.id;$('courseSubject').value=course.subject;$('courseFormation').value=course.formation||'';$('courseTitle').value=course.title;$('courseDescription').value=course.description||'';$('courseAccessLevel').value=course.access_level;$('coursePublish').checked=course.is_published;$('courseSaveButton').textContent='Mettre à jour le cours';$('adminCourseForm').scrollIntoView({behavior:'smooth',block:'center'});});card.append(edit);const lessons=(result.lessons||[]).filter(l=>l.course_id===course.id);card.append(node('p','small muted',`${lessons.length} leçon(s)`));for(const lesson of lessons){const line=node('div','lesson');line.append(node('p','small',lesson.title));const lessonEdit=node('button','btn ghost','Modifier la leçon');lessonEdit.type='button';lessonEdit.addEventListener('click',()=>{editingLessonId=lesson.id;$('lessonCourse').value=lesson.course_id;$('lessonTitle').value=lesson.title;$('lessonBody').value=lesson.body_md;$('lessonPosition').value=lesson.position;$('lessonAccessLevel').value=lesson.access_level;$('lessonPublish').checked=lesson.is_published;$('lessonSaveButton').textContent='Mettre à jour la leçon';$('adminLessonForm').scrollIntoView({behavior:'smooth',block:'center'});});line.append(lessonEdit);card.append(line);}box.append(card);}
  await loadAdminDocuments();
}
$('adminCourseForm').addEventListener('submit',async(event)=>{
  event.preventDefault();const button=$('courseSaveButton');button.disabled=true;
  try{const {data}=await client.auth.getSession();const response=await edgeFetch('admin-upsert-course',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token||''}`},body:JSON.stringify({course_id:editingCourseId,subject:$('courseSubject').value,formation:$('courseFormation').value,title:$('courseTitle').value,description:$('courseDescription').value,access_level:$('courseAccessLevel').value,is_published:$('coursePublish').checked})});const result=await response.json().catch(()=>({}));if(!response.ok||!result.ok)throw new Error(result.error||'Cours non enregistré.');status('adminPaymentStatus','Cours enregistré.','ok');$('adminCourseForm').reset();editingCourseId=null;$('courseSaveButton').textContent='Enregistrer le cours';await loadAdminCourses();}catch(error){status('adminPaymentStatus',error.message||'Cours non enregistré.','error');}finally{button.disabled=false;}
});
$('adminLessonForm').addEventListener('submit',async(event)=>{
  event.preventDefault();const button=$('lessonSaveButton');button.disabled=true;
  try{const {data}=await client.auth.getSession();const response=await edgeFetch('admin-upsert-lesson',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token||''}`},body:JSON.stringify({lesson_id:editingLessonId,course_id:$('lessonCourse').value,title:$('lessonTitle').value,body_md:$('lessonBody').value,position:Number($('lessonPosition').value),access_level:$('lessonAccessLevel').value,is_published:$('lessonPublish').checked})});const result=await response.json().catch(()=>({}));if(!response.ok||!result.ok)throw new Error(result.error||'Leçon non enregistrée.');status('adminPaymentStatus','Leçon enregistrée.','ok');$('adminLessonForm').reset();editingLessonId=null;$('lessonSaveButton').textContent='Enregistrer la leçon';await loadAdminCourses();}catch(error){status('adminPaymentStatus',error.message||'Leçon non enregistrée.','error');}finally{button.disabled=false;}
});
$('refreshAdminCourses').addEventListener('click',loadAdminCourses);

async function loadAdminAnnouncements() {
  if(!client||!currentUser)return;
  const box=$('adminAnnouncementsList');box.replaceChildren(node('p','empty','Chargement des annonces…'));
  const {data}=await client.auth.getSession();
  const response=await edgeFetch('admin-list-announcements',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});
  const result=await response.json().catch(()=>({}));box.replaceChildren();
  if(!response.ok||!result.ok){box.append(node('p','empty',result.error||'Gestion des annonces indisponible.'));return;}
  if(!result.announcements?.length){box.append(node('p','empty','Aucune annonce enregistrée.'));return;}
  for(const item of result.announcements){const card=node('article','item');card.append(node('strong','',item.title));card.append(node('p','small muted',`${item.audience==='all'?'Tous les visiteurs':'Candidats actifs'} · ${item.is_published?'Publiée':'Brouillon'} · ${safeDate(item.publish_at)}`));card.append(node('p','',item.body));box.append(card);}
}
$('adminAnnouncementForm').addEventListener('submit',async(event)=>{
  event.preventDefault();const button=$('announcementSaveButton');button.disabled=true;
  try{
    const {data}=await client.auth.getSession();
    const response=await edgeFetch('admin-upsert-announcement',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token||''}`},body:JSON.stringify({title:$('announcementTitle').value,body:$('announcementBody').value,audience:$('announcementAudience').value,is_published:$('announcementPublish').checked})});
    const result=await response.json().catch(()=>({}));if(!response.ok||!result.ok)throw new Error(result.error||'Annonce non enregistrée.');
    status('adminPaymentStatus','Annonce enregistrée.','ok');$('adminAnnouncementForm').reset();await loadAdminAnnouncements();await loadCandidateAnnouncements();
  }catch(error){status('adminPaymentStatus',error.message||'Annonce non enregistrée.','error');}
  finally{button.disabled=false;}
});

async function loadAdminPremiumOptions() {
  if(!client||!currentUser)return;
  const box=$('adminPremiumList');box.replaceChildren(node('p','empty','Chargement des paiements Premium…'));
  const {data}=await client.auth.getSession();
  const response=await edgeFetch('admin-list-premium-options',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});
  const result=await response.json().catch(()=>({}));box.replaceChildren();
  if(!response.ok||!result.ok){box.append(node('p','empty',result.error||'Droits Premium indisponibles.'));return;}
  const documents=result.documents||[];
  const pending=(result.payments||[]).filter(payment=>(payment.granted_document_ids||[]).length<documents.length);
  if(!pending.length){box.append(node('p','empty','Aucun paiement Premium confirmé en attente d’attribution.'));return;}
  for(const payment of pending){
    const card=node('article','item');
    card.append(node('strong','',`${payment.candidate_name} — ${payment.service_label||payment.service_code}`));
    card.append(node('p','small muted',`${payment.candidate_phone||'—'} · ${payment.reference} · ${formatCfa(payment.amount)}`));
    const select=node('select','');select.setAttribute('aria-label','Document Premium à ouvrir');
    const available=documents.filter(doc=>!(payment.granted_document_ids||[]).includes(doc.id));
    select.append(new Option('Choisir un document Premium',''));
    for(const doc of available)select.append(new Option(doc.title,doc.id));
    const grant=node('button','btn','Accorder l’accès');grant.type='button';grant.disabled=!available.length;
    grant.addEventListener('click',async()=>{
      if(!select.value)return;grant.disabled=true;
      const {data:session}=await client.auth.getSession();
      const r=await edgeFetch('admin-grant-premium-access',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.session?.access_token||''}`},body:JSON.stringify({payment_id:payment.id,document_id:select.value})});
      const out=await r.json().catch(()=>({}));
      if(!r.ok||!out.ok){status('adminPaymentStatus',out.error||'Attribution Premium non enregistrée.','error');grant.disabled=false;return;}
      status('adminPaymentStatus','Accès Premium accordé. Le document apparaîtra dans l’espace candidat après actualisation.','ok');await loadAdminPremiumOptions();
    });
    card.append(select,grant);box.append(card);
  }
}
$('refreshAdminPayments').addEventListener('click', loadAdminPayments);
$('refreshAdminRequests').addEventListener('click', loadAdminServiceRequests);
$('refreshAdminInscriptions').addEventListener('click', loadAdminInscriptions);
$('refreshAdminPremium').addEventListener('click',loadAdminPremiumOptions);





async function loadCandidatePaymentAdjustments(){const box=$('candidateAdjustmentList');if(!box||!client||!currentUser)return;box.replaceChildren(node('p','empty','Chargement des demandes…'));const {data}=await client.auth.getSession();const r=await edgeFetch('candidate-list-payment-adjustments',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});const out=await r.json().catch(()=>({}));box.replaceChildren();if(!r.ok||!out.ok){box.append(node('p','empty',out.error||'Historique indisponible.'));return;}if(!out.requests?.length){box.append(node('p','empty','Aucune demande de réexamen.'));return;}for(const req of out.requests){const card=node('article','item');card.append(node('strong','',`${req.adjustment_type} · ${req.payments?.reference||'Paiement'}`));card.append(node('p','small muted',`${req.status} · ${safeDate(req.created_at)}`));card.append(node('p','small',req.reason));if(req.decision_note)card.append(node('p','small muted',req.decision_note));box.append(card);}}
$('paymentAdjustmentForm')?.addEventListener('submit',async(event)=>{event.preventDefault();const button=$('adjustmentSubmitButton');button.disabled=true;try{const {data}=await client.auth.getSession();const amount=$('adjustmentAmount').value;const r=await edgeFetch('candidate-request-payment-adjustment',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token||''}`},body:JSON.stringify({payment_id:$('adjustmentPayment').value,adjustment_type:$('adjustmentType').value,amount:amount?Number(amount):null,reason:$('adjustmentReason').value})});const out=await r.json().catch(()=>({}));if(!r.ok||!out.ok)throw new Error(out.error||'Demande non transmise.');status('adjustmentStatus',out.message,'ok');$('adjustmentReason').value='';$('adjustmentAmount').value='';await loadCandidatePaymentAdjustments();}catch(error){status('adjustmentStatus',error.message,'error');}finally{button.disabled=false;}});

async function loadAdminAdjustments(){const box=$('adminAdjustmentList');if(!box||!client||!currentUser)return;box.replaceChildren(node('p','empty','Chargement des demandes de réexamen…'));const {data}=await client.auth.getSession();const r=await edgeFetch('admin-list-payment-adjustments',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});const out=await r.json().catch(()=>({}));box.replaceChildren();if(!r.ok||!out.ok){box.append(node('p','empty',out.error||'File indisponible.'));return;}if(!out.requests?.length){box.append(node('p','empty','Aucune demande de réexamen.'));return;}for(const req of out.requests){const card=node('article','item');card.append(node('strong','',`${req.adjustment_type} — ${req.payments?.reference||req.payment_id}`));card.append(node('p','small muted',`${req.payments?.amount||'—'} F CFA · ${req.status} · candidat ${req.requested_by||'—'}`));card.append(node('p','small',req.reason));if(req.status==='pending'||req.status==='approved'){const decisions=req.status==='pending'?[['approved','Approuver la demande'],['rejected','Rejeter la demande']]:[['processed','Consigner le traitement manuel']];for(const [decision,label] of decisions){const btn=node('button','btn ghost',label);btn.type='button';btn.addEventListener('click',async()=>{let note=window.prompt(decision==='processed'?'Décrivez le traitement manuel réellement effectué :':'Motif ou note administrative :')||'';let ref='';if(decision==='processed')ref=window.prompt('Référence du traitement manuel / reçu :')||'';if(decision==='processed'&&(note.trim().length<5||ref.trim().length<3))return;btn.disabled=true;try{const {data:session}=await client.auth.getSession();const rr=await edgeFetch('admin-update-payment-adjustment',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.session?.access_token||''}`},body:JSON.stringify({request_id:req.id,status:decision,note,resolution_reference:ref})});const result=await rr.json().catch(()=>({}));if(!rr.ok||!result.ok)throw new Error(result.error||'Décision non enregistrée.');status('adminPaymentStatus',result.message,'ok');await loadAdminAdjustments();}catch(error){status('adminPaymentStatus',error.message,'error');btn.disabled=false;}});card.append(btn);}}box.append(card);}}
$('refreshAdminAdjustments')?.addEventListener('click',loadAdminAdjustments);

async function loadCandidateHomework(){
 const box=$('candidateHomeworkList');if(!box||!client||!currentUser)return;box.replaceChildren(node('p','empty','Chargement des devoirs…'));const {data}=await client.auth.getSession();const r=await edgeFetch('candidate-list-homework',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});const out=await r.json().catch(()=>({}));box.replaceChildren();if(!r.ok||!out.ok){box.append(node('p','empty',out.error||'Devoirs indisponibles.'));return;}if(!out.assignments?.length){box.append(node('p','empty','Aucun devoir publié pour votre formation.'));return;}
 for(const a of out.assignments){const card=node('article','item');card.append(node('strong','',a.title));card.append(node('p','small muted',`${a.subject} · ${a.formation} · ${a.assignment_type} · ${a.due_at?safeDate(a.due_at):'Sans date limite'}`));card.append(node('p','',a.instructions));const existing=(a.homework_submissions||[])[0];if(existing){card.append(node('p','small muted',`Remise : ${existing.status} · ${safeDate(existing.submitted_at)}`));if(existing.feedback)card.append(node('p','small',`Retour pédagogique : ${existing.feedback}`));}else{const form=node('form','');const answer=node('textarea','');answer.rows=5;answer.maxLength=12000;answer.placeholder='Rédigez votre réponse ici…';answer.required=true;const send=node('button','btn','Remettre le devoir');send.type='submit';form.append(answer,send);form.addEventListener('submit',async(ev)=>{ev.preventDefault();send.disabled=true;try{const {data:session}=await client.auth.getSession();const rr=await edgeFetch('candidate-submit-homework',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.session?.access_token||''}`},body:JSON.stringify({assignment_id:a.id,submission_text:answer.value})});const result=await rr.json().catch(()=>({}));if(!rr.ok||!result.ok)throw new Error(result.error||'Remise non enregistrée.');status('courseAccessStatus','Devoir remis avec succès.','ok');await loadCandidateHomework();}catch(error){status('courseAccessStatus',error.message,'error');send.disabled=false;}});card.append(form);}box.append(card);}
}

let editingHomeworkId=null;
async function loadAdminHomework(){
 const box=$('adminHomeworkList');if(!box||!client||!currentUser)return;box.replaceChildren(node('p','empty','Chargement des devoirs et remises…'));const {data}=await client.auth.getSession();const r=await edgeFetch('admin-list-homework',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});const out=await r.json().catch(()=>({}));box.replaceChildren();if(!r.ok||!out.ok){box.append(node('p','empty',out.error||'Gestion indisponible.'));return;}if(!out.assignments?.length){box.append(node('p','empty','Aucun devoir enregistré.'));return;}
 for(const a of out.assignments){const card=node('article','item');card.append(node('strong','',a.title));card.append(node('p','small muted',`${a.subject} · ${a.formation} · ${a.assignment_type} · ${a.is_published?'Publié':'Brouillon'}`));const edit=node('button','btn ghost','Modifier le devoir');edit.type='button';edit.addEventListener('click',()=>{editingHomeworkId=a.id;$('homeworkTitle').value=a.title;$('homeworkSubject').value=a.subject;$('homeworkFormation').value=a.formation;$('homeworkType').value=a.assignment_type;$('homeworkDue').value=a.due_at?new Date(a.due_at).toISOString().slice(0,16):'';$('homeworkInstructions').value=a.instructions;$('homeworkPublish').checked=a.is_published;$('homeworkSaveButton').textContent='Mettre à jour le devoir';});card.append(edit);
  for(const sub of a.homework_submissions||[]){const line=node('div','lesson');line.append(node('p','small',`Candidat ${sub.user_id} · ${sub.status} · ${safeDate(sub.submitted_at)}`));line.append(node('p','small',sub.submission_text||''));if(sub.feedback)line.append(node('p','small muted',`Retour précédent : ${sub.feedback}`));const feedback=node('textarea','');feedback.rows=2;feedback.maxLength=5000;feedback.placeholder='Retour pédagogique (aucun barème n’est imposé ici)';const save=node('button','btn ghost','Enregistrer le retour');save.type='button';save.addEventListener('click',async()=>{save.disabled=true;try{const {data:session}=await client.auth.getSession();const rr=await edgeFetch('admin-return-homework',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.session?.access_token||''}`},body:JSON.stringify({submission_id:sub.id,feedback:feedback.value})});const result=await rr.json().catch(()=>({}));if(!rr.ok||!result.ok)throw new Error(result.error||'Retour non enregistré.');status('adminPaymentStatus','Retour pédagogique enregistré.','ok');await loadAdminHomework();}catch(error){status('adminPaymentStatus',error.message,'error');save.disabled=false;}});line.append(feedback,save);card.append(line);}box.append(card);}
}
$('adminHomeworkForm')?.addEventListener('submit',async(event)=>{event.preventDefault();const button=$('homeworkSaveButton');button.disabled=true;try{const {data}=await client.auth.getSession();const r=await edgeFetch('admin-upsert-homework',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token||''}`},body:JSON.stringify({assignment_id:editingHomeworkId,title:$('homeworkTitle').value,subject:$('homeworkSubject').value,formation:$('homeworkFormation').value,assignment_type:$('homeworkType').value,due_at:$('homeworkDue').value?new Date($('homeworkDue').value).toISOString():null,instructions:$('homeworkInstructions').value,is_published:$('homeworkPublish').checked})});const out=await r.json().catch(()=>({}));if(!r.ok||!out.ok)throw new Error(out.error||'Devoir non enregistré.');status('adminPaymentStatus','Devoir enregistré.','ok');$('adminHomeworkForm').reset();editingHomeworkId=null;$('homeworkSaveButton').textContent='Enregistrer le devoir';await loadAdminHomework();}catch(error){status('adminPaymentStatus',error.message,'error');}finally{button.disabled=false;}});
$('refreshAdminHomework')?.addEventListener('click',loadAdminHomework);

async function loadCandidateVideos(){
 const box=$('candidateVideoCatalog');if(!box||!client||!currentUser)return;box.replaceChildren(node('p','empty','Chargement des vidéos…'));
 const {data}=await client.auth.getSession();const r=await edgeFetch('candidate-list-videos',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});const out=await r.json().catch(()=>({}));box.replaceChildren();
 if(!r.ok||!out.ok){box.append(node('p','empty',out.error||'Vidéothèque indisponible.'));return;}
 if(!out.videos?.length){box.append(node('p','empty','Aucune vidéo publiée et autorisée pour votre formation.'));return;}
 for(const video of out.videos){const card=node('article','item');card.append(node('strong','',video.title));card.append(node('p','small muted',`${video.subject} · ${video.formation||'Ressource gratuite'} · ${video.content_type}`));if(video.description)card.append(node('p','small',video.description));if(video.playback_url){const link=node('a','btn ghost','Lire la vidéo');link.href=video.playback_url;link.target='_blank';link.rel='noopener noreferrer';card.append(link);}box.append(card);}
}

let editingVideoId=null;
async function loadAdminVideos(){
 const box=$('adminVideoList');if(!box||!client||!currentUser)return;box.replaceChildren(node('p','empty','Chargement du catalogue vidéo…'));
 const {data}=await client.auth.getSession();const r=await edgeFetch('admin-list-videos',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});const out=await r.json().catch(()=>({}));box.replaceChildren();
 if(!r.ok||!out.ok){box.append(node('p','empty',out.error||'Catalogue indisponible.'));return;}
 if(!out.videos?.length){box.append(node('p','empty','Aucune vidéo enregistrée.'));return;}
 for(const video of out.videos){const card=node('article','item');card.append(node('strong','',video.title));card.append(node('p','small muted',`${video.subject} · ${video.formation||'—'} · ${video.provider} · ${video.is_published?'Publié':'Brouillon'}`));const edit=node('button','btn ghost','Modifier');edit.type='button';edit.addEventListener('click',()=>{editingVideoId=video.id;$('videoTitle').value=video.title;$('videoSubject').value=video.subject;$('videoFormation').value=video.formation||'';$('videoContentType').value=video.content_type;$('videoProvider').value=video.provider;$('videoUrl').value=video.playback_url||'';$('videoAccessLevel').value=video.access_level;$('videoPosition').value=video.position;$('videoPublish').checked=video.is_published;$('videoSaveButton').textContent='Mettre à jour la vidéo';$('adminVideoForm').scrollIntoView({behavior:'smooth',block:'center'});});card.append(edit);box.append(card);}
}
$('adminVideoForm')?.addEventListener('submit',async(event)=>{event.preventDefault();const button=$('videoSaveButton');button.disabled=true;try{const {data}=await client.auth.getSession();const r=await edgeFetch('admin-upsert-video',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token||''}`},body:JSON.stringify({video_id:editingVideoId,title:$('videoTitle').value,subject:$('videoSubject').value,formation:$('videoFormation').value,content_type:$('videoContentType').value,provider:$('videoProvider').value,playback_url:$('videoUrl').value,access_level:$('videoAccessLevel').value,position:Number($('videoPosition').value),is_published:$('videoPublish').checked})});const out=await r.json().catch(()=>({}));if(!r.ok||!out.ok)throw new Error(out.error||'Vidéo non enregistrée.');status('adminPaymentStatus','Vidéo enregistrée.','ok');$('adminVideoForm').reset();editingVideoId=null;$('videoSaveButton').textContent='Enregistrer la vidéo';await loadAdminVideos();}catch(error){status('adminPaymentStatus',error.message||'Vidéo non enregistrée.','error');}finally{button.disabled=false;}});
$('refreshAdminVideos')?.addEventListener('click',loadAdminVideos);

async function loadCandidateSupportTickets() {
  const box=$('candidateSupportTicketList'); if(!box||!client||!currentUser)return;
  box.replaceChildren(node('p','empty','Chargement de vos demandes…'));
  const {data}=await client.auth.getSession();
  const response=await edgeFetch('candidate-list-support-tickets',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});
  const result=await response.json().catch(()=>({}));box.replaceChildren();
  if(!response.ok||!result.ok){box.append(node('p','empty',result.error||'Assistance indisponible.'));return;}
  if(!result.tickets?.length){box.append(node('p','empty','Vous n’avez pas encore ouvert de ticket.'));return;}
  for(const ticket of result.tickets){
    const card=node('article','item');card.append(node('strong','',`${ticket.reference} — ${ticket.subject}`));
    card.append(node('p','small muted',`${ticket.category} · ${ticket.status} · ${safeDate(ticket.created_at)}`));
    card.append(node('p','',ticket.description||''));
    for(const message of ticket.support_ticket_messages||[]){const line=node('p','small',`${message.sender_role==='admin'?'Équipe LS-PSYCHOPEDA':'Vous'} : ${message.message}`);card.append(line);}
    if(['received','in_progress','waiting_candidate'].includes(ticket.status)){
      const form=node('form','');const reply=node('textarea','');reply.rows=2;reply.maxLength=5000;reply.placeholder='Votre réponse…';reply.required=true;
      const send=node('button','btn ghost','Répondre');send.type='submit';form.append(reply,send);
      form.addEventListener('submit',async(ev)=>{ev.preventDefault();send.disabled=true;try{const {data:session}=await client.auth.getSession();const r=await edgeFetch('candidate-reply-support-ticket',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.session?.access_token||''}`},body:JSON.stringify({ticket_id:ticket.id,message:reply.value})});const out=await r.json().catch(()=>({}));if(!r.ok||!out.ok)throw new Error(out.error||'Réponse non enregistrée.');status('supportTicketStatus','Réponse transmise.','ok');await loadCandidateSupportTickets();}catch(error){status('supportTicketStatus',error.message,'error');send.disabled=false;}});
      card.append(form);
    }
    box.append(card);
  }
}

$('supportTicketForm')?.addEventListener('submit',async(event)=>{
  event.preventDefault();if(!client){status('supportTicketStatus','Connexion indisponible.','error');return;}
  const button=$('supportSubmitButton');button.disabled=true;
  try{const {data}=await client.auth.getSession();const response=await edgeFetch('submit-support-ticket',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token||''}`},body:JSON.stringify({category:$('supportCategory').value,subject:$('supportSubject').value,description:$('supportDescription').value})});const result=await response.json().catch(()=>({}));if(!response.ok||!result.ok)throw new Error(result.error||'Demande non enregistrée.');status('supportTicketStatus',`Demande enregistrée : ${result.ticket.reference}.`,'ok');$('supportTicketForm').reset();await loadCandidateSupportTickets();}catch(error){status('supportTicketStatus',error.message||'Demande non enregistrée.','error');}finally{button.disabled=false;}
});
$('refreshSupportTickets')?.addEventListener('click',loadCandidateSupportTickets);



async function loadAdminUrgentEngine(){
 const box=$('adminUrgentEngineList');if(!box||!client||!currentUser)return;box.replaceChildren(node('p','empty','Chargement des campagnes et réservations…'));
 const {data}=await client.auth.getSession();const r=await edgeFetch('admin-list-urgent-engine',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});const out=await r.json().catch(()=>({}));box.replaceChildren();
 if(!r.ok||!out.ok){box.append(node('p','empty',out.error||'Suivi indisponible.'));return;}
 for(const campaign of out.campaigns||[]){const card=node('article','item');const used=(out.reservations||[]).filter(x=>x.campaign_id===campaign.id&&['reserved','fulfilled'].includes(x.reservation_status)).length;card.append(node('strong','',campaign.title));card.append(node('p','small muted',`${campaign.campaign_code} · ${used}/${campaign.capacity} places attribuées · ${campaign.is_active?'Campagne activée':'Campagne inactive'} · ${safeDate(campaign.starts_at)} → ${safeDate(campaign.ends_at)}`));box.append(card);}
 if(!(out.campaigns||[]).length)box.append(node('p','empty','Aucune campagne créée. Aucune place n’est annoncée comme disponible.'));
 for(const reservation of out.reservations||[]){const card=node('article','item');const req=reservation.candidate_service_requests||{};card.append(node('strong','',`${req.reference||'Demande'} — ${req.full_name||'Candidat'}`));card.append(node('p','small muted',`${req.phone||'—'} · ${reservation.eligibility_status} · ${reservation.reservation_status} · place ${reservation.slot_number??'non attribuée'}`));
  if(reservation.eligibility_status==='pending'&&reservation.reservation_status==='pending'){for(const [decision,label] of [['approved','Valider l’éligibilité et attribuer une place'],['rejected','Refuser']]){const btn=node('button','btn ghost',label);btn.type='button';btn.addEventListener('click',async()=>{btn.disabled=true;try{const {data:session}=await client.auth.getSession();const rr=await edgeFetch('admin-review-urgent-engine-reservation',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.session?.access_token||''}`},body:JSON.stringify({reservation_id:reservation.id,decision})});const result=await rr.json().catch(()=>({}));if(!rr.ok||!result.ok)throw new Error(result.error||'Décision non enregistrée.');status('adminPaymentStatus',decision==='approved'?`Place ${result.result.slot_number} attribuée.`:'Demande refusée.','ok');await loadAdminUrgentEngine();}catch(error){status('adminPaymentStatus',error.message,'error');btn.disabled=false;}});card.append(btn);}}
  box.append(card);
 }
}
$('refreshAdminUrgentEngine')?.addEventListener('click',loadAdminUrgentEngine);
$('urgentCampaignForm')?.addEventListener('submit',async(event)=>{event.preventDefault();const button=$('urgentCampaignSave');button.disabled=true;try{const {data}=await client.auth.getSession();const r=await edgeFetch('admin-upsert-urgent-engine-campaign',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token||''}`},body:JSON.stringify({campaign_code:$('urgentCampaignCode').value,title:$('urgentCampaignTitle').value,capacity:Number($('urgentCampaignCapacity').value),starts_at:new Date($('urgentCampaignStart').value).toISOString(),ends_at:new Date($('urgentCampaignEnd').value).toISOString(),is_active:$('urgentCampaignActive').checked})});const out=await r.json().catch(()=>({}));if(!r.ok||!out.ok)throw new Error(out.error||'Campagne non enregistrée.');status('adminPaymentStatus','Campagne enregistrée.','ok');$('urgentCampaignForm').reset();$('urgentCampaignCapacity').value='15';await loadAdminUrgentEngine();}catch(error){status('adminPaymentStatus',error.message||'Campagne non enregistrée.','error');}finally{button.disabled=false;}});

async function loadAdminMetrics(){
 const box=$('adminMetrics');if(!box||!client||!currentUser)return;box.replaceChildren(node('p','empty','Calcul des indicateurs…'));
 const {data}=await client.auth.getSession();const r=await edgeFetch('admin-dashboard-metrics',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});const out=await r.json().catch(()=>({}));box.replaceChildren();
 if(!r.ok||!out.ok){box.append(node('p','empty',out.error||'Indicateurs indisponibles.'));return;}
 const cards=[['Demandes reçues',out.requests.total],['Inscriptions',out.inscriptions.total],['Paiements confirmés',`${formatCfa(out.payments.confirmed_amount)}`],['Paiements en attente',out.payments.pending_count],['Tickets assistance',out.support.total],['Prospects tracés',out.leads.total]];
 for(const [label,value] of cards){const card=node('article','item');card.append(node('p','small muted',label));card.append(node('strong','',String(value)));box.append(card);}
 const sources=node('article','item');sources.append(node('strong','','Sources des prospects'));const sourceRows=Object.entries(out.leads.by_source||{});if(!sourceRows.length)sources.append(node('p','small muted','Aucune provenance enregistrée.'));for(const [name,count] of sourceRows)sources.append(node('p','small',`${name} : ${count}`));box.append(sources);
 const requests=node('article','item');requests.append(node('strong','','Demandes par statut'));for(const [name,count] of Object.entries(out.requests.by_status||{}))requests.append(node('p','small',`${name} : ${count}`));box.append(requests);
 box.append(node('p','small muted',`Mis à jour le ${safeDate(out.generated_at)}`));
}
$('refreshAdminMetrics')?.addEventListener('click',loadAdminMetrics);

async function loadAdminSupportTickets(){
  const box=$('adminSupportTicketList');if(!box||!client||!currentUser)return;
  box.replaceChildren(node('p','empty','Chargement des tickets…'));
  const {data}=await client.auth.getSession();const response=await edgeFetch('admin-list-support-tickets',{headers:{Authorization:`Bearer ${data.session?.access_token||''}`}});const result=await response.json().catch(()=>({}));box.replaceChildren();
  if(!response.ok||!result.ok){box.append(node('p','empty',result.error||'File indisponible.'));return;}
  if(!result.tickets?.length){box.append(node('p','empty','Aucun ticket enregistré.'));return;}
  for(const ticket of result.tickets){const card=node('article','item');card.append(node('strong','',`${ticket.reference} — ${ticket.subject}`));card.append(node('p','small muted',`${ticket.category} · ${ticket.status} · candidat ${ticket.user_id}`));card.append(node('p','',ticket.description||''));
    for(const message of ticket.support_ticket_messages||[])card.append(node('p','small',`${message.sender_role==='admin'?'Équipe':'Candidat'} : ${message.message}`));
    const statusSelect=node('select','');for(const [value,label] of [['received','Reçu'],['in_progress','En cours'],['waiting_candidate','Attente candidat'],['resolved','Résolu'],['closed','Clôturé']])statusSelect.append(new Option(label,value));statusSelect.value=ticket.status;
    const note=node('textarea','');note.rows=2;note.maxLength=5000;note.placeholder='Réponse au candidat (facultatif)';
    const save=node('button','btn','Mettre à jour');save.type='button';save.addEventListener('click',async()=>{save.disabled=true;try{const {data:session}=await client.auth.getSession();const r=await edgeFetch('admin-update-support-ticket',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.session?.access_token||''}`},body:JSON.stringify({ticket_id:ticket.id,status:statusSelect.value,message:note.value})});const out=await r.json().catch(()=>({}));if(!r.ok||!out.ok)throw new Error(out.error||'Ticket non mis à jour.');status('adminPaymentStatus','Ticket mis à jour.','ok');await loadAdminSupportTickets();}catch(error){status('adminPaymentStatus',error.message,'error');save.disabled=false;}});
    card.append(statusSelect,note,save);box.append(card);
  }
}
$('refreshAdminSupportTickets')?.addEventListener('click',loadAdminSupportTickets);

document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
  const selected = button.dataset.tab;
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
  ['overview','payments','courses','admin','announcements','support'].forEach(tab => $('tab-' + tab).classList.toggle('hidden', tab !== selected));
  if (selected === 'support') loadCandidateSupportTickets();
  if (selected === 'courses') { loadCandidateVideos(); loadCandidateHomework(); }
  if (selected === 'admin') { loadAdminMetrics(); loadAdminAdjustments(); loadAdminUrgentEngine(); loadAdminHomework(); loadAdminPayments(); loadAdminServiceRequests(); loadAdminDiagnosticRequests(); loadAdminInscriptions(); loadAdminPremiumOptions(); loadAdminAnnouncements(); loadAdminCourses(); loadAdminDailyExercises(); loadAdminSupportTickets(); loadAdminVideos(); }
}));

if(client) client.auth.onAuthStateChange((event,session)=>{
  if(event==='PASSWORD_RECOVERY'){$('passwordRecoveryPanel').classList.remove('hidden');$('authPanel').classList.add('hidden');$('dashboard').classList.add('hidden');}
  if(session?.user&&currentUser?.id!==session.user.id){
    const user=session.user;
    Promise.resolve().then(async()=>{
      if(user.email_confirmed_at && ['INITIAL_SESSION','SIGNED_IN','USER_UPDATED'].includes(event)) await activateConfirmedCandidate(user);
      await loadDashboard(user);
    });
  }
  if(!session&&event==='SIGNED_OUT'){currentUser=null;showDashboard(false);}
});
refreshSession();
