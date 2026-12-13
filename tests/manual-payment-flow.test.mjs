import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../site/espace-candidat.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../site/candidate-portal.js', import.meta.url), 'utf8');
const submit = readFileSync(new URL('../netlify/functions/submit-manual-payment.mjs', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../netlify/functions/admin-list-payments.mjs', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../docs/reference-only-migrations/20261207170000_manual_payment_proof_upload.sql', import.meta.url), 'utf8');
test('candidate UI collects manual payment details and proof', () => {
  for (const id of ['manualService','manualAmount','manualMethod','manualReference','manualProof','manualPaymentForm']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /20 000 F CFA/); assert.match(html, /10 000 F CFA/); assert.match(html, /value=\"auscultation\" disabled/);
});
test('manual submission validates the signed-in candidate and server-side amount', () => {
  assert.match(submit, /auth\/v1\/user/); assert.match(submit, /profiles/); assert.match(submit, /validateManualPaymentInput/);
  assert.match(submit, /proof_path/); assert.doesNotMatch(submit, /provider_reference:|candidate_name:/);
  assert.match(submit, /diagnostic_request_id/);
  assert.match(submit, /service_code:/); assert.match(submit, /validateManualPaymentInput/);
});
test('storage upload policy restricts candidates to their own private folder', () => {
  assert.match(migration, /public = false/); assert.match(migration, /storage\.foldername\(name\).*auth\.uid\(\)/s);
  assert.match(migration, /for insert to authenticated/i);
});
test('admin queue and decision UI call protected Netlify functions', () => {
  assert.match(admin, /role/); assert.match(admin, /admin/);
  assert.match(js, /admin-list-payments/); assert.match(js, /admin-verify-payment/);
});
test('course documents are loaded through RLS and signed URLs', () => {
  assert.match(js, /from\('documents'\)/); assert.match(js, /createSignedUrl/); assert.match(js, /mode veille/);
});

test('candidate portal no longer queries absent generation tables or columns', () => {
  assert.doesNotMatch(js, /from\(['\"]candidate_pre_registrations['\"]\)|select\([^)]*candidate_code/);
  assert.match(js, /auth\.signUp/); assert.match(js, /signInWithPassword/); assert.match(js, /emailRedirectTo/);
  assert.match(js, /auth\.resend/); assert.match(js, /resetPasswordForEmail/); assert.match(js, /auth\.updateUser/);
  assert.match(js, /auth\.verifyOtp\(\{email,token,type:'email'\}/);\n  assert.doesNotMatch(js, /signInWithOtp|type:\s*['\"]sms['\"]/);
});

test('le tableau de bord admin est réellement affichable et charge sa file', () => {
  assert.match(js, /\['overview','payments','courses','admin','announcements','support'\]/);
  assert.match(js, /if \(selected === 'admin'\) \{ loadAdminMetrics\(\); loadAdminAdjustments\(\); loadAdminUrgentEngine\(\); loadAdminHomework\(\); loadAdminPayments\(\); loadAdminServiceRequests\(\); loadAdminDiagnosticRequests\(\); loadAdminInscriptions\(\); loadAdminPremiumOptions\(\); loadAdminAnnouncements\(\); loadAdminCourses\(\); loadAdminDailyExercises\(\); loadAdminSupportTickets\(\); loadAdminVideos\(\); \}/);
});

test('la vitrine charge une configuration Supabase déconnectée par défaut', () => {
  const config = readFileSync(new URL('../site/candidate-config.js', import.meta.url), 'utf8');
  assert.match(html, /candidate-config\.js/);
  const storefront = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  assert.match(storefront, /candidate-config\.js/);
  assert.match(config, /\"environment\": \"preview\"/);
  assert.match(config, /\"projectRef\": \"\"/);
  assert.match(config, /\"publishableKey\": \"\"/);
  assert.match(config, /\"allowProduction\": false/);
  assert.doesNotMatch(config, /sb_secret_[A-Za-z0-9_-]{8,}/i);
});

test('le formulaire public de demande ne prétend pas créer un compte ni un paiement', () => {
  const storefront = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(storefront, /create-diagnostic-request/);
  assert.match(storefront, /public-service-request\.js/);
  assert.match(storefront, /L’envoi de ce formulaire ne crée pas encore un compte candidat/);
  const publicRequest = readFileSync(new URL('../site/public-service-request.js', import.meta.url), 'utf8');
  assert.match(publicRequest, /submit-service-request/);
});

test('les fonctions validées sont isolées dans le répertoire Netlify publié', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const entries = readdirSync(new URL('../netlify/functions/', import.meta.url), { withFileTypes: true });
  assert.ok(entries.every(entry => entry.isFile()), 'aucun sous-dossier ou module helper dans le dossier auto-découvert');
  const active = entries.filter(entry => entry.isFile() && entry.name.endsWith('.mjs')).map(entry => entry.name);
  assert.deepEqual(active.sort(), ['activate-candidate-account.mjs','candidate-list-service-requests.mjs','candidate-list-support-tickets.mjs','candidate-reply-support-ticket.mjs','candidate-list-videos.mjs','candidate-list-homework.mjs','candidate-submit-homework.mjs','candidate-request-payment-adjustment.mjs','candidate-list-payment-adjustments.mjs','daily-exercise-correction.mjs','daily-exercise-list.mjs','daily-exercise-quota.mjs','daily-exercise-request-otp.mjs','daily-exercise-submit.mjs','admin-list-daily-exercises.mjs','admin-list-diagnostic-requests.mjs','admin-update-diagnostic-request.mjs','admin-upsert-daily-exercise.mjs','admin-grant-premium-access.mjs','admin-list-announcements.mjs','admin-list-courses.mjs','admin-list-inscriptions.mjs','admin-list-payments.mjs','admin-list-premium-options.mjs','admin-list-service-requests.mjs','admin-list-support-tickets.mjs','admin-update-support-ticket.mjs','admin-dashboard-metrics.mjs','admin-list-urgent-engine.mjs','admin-upsert-urgent-engine-campaign.mjs','admin-review-urgent-engine-reservation.mjs','admin-list-homework.mjs','admin-upsert-homework.mjs','admin-return-homework.mjs','admin-list-payment-adjustments.mjs','admin-update-payment-adjustment.mjs','admin-list-videos.mjs','admin-upsert-video.mjs','admin-update-inscription.mjs','admin-update-service-request.mjs','admin-upsert-announcement.mjs','admin-upsert-course.mjs','admin-upsert-lesson.mjs','admin-verify-payment.mjs','public-list-announcements.mjs','submit-diagnostic.mjs','submit-manual-payment.mjs','submit-service-request.mjs','submit-support-ticket.mjs'].sort());
  const config = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  assert.match(config, /publish = "site"/);
  assert.match(config, /functions = "netlify\/functions"/);
});

test('création de compte par e-mail, confirmation et récupération du mot de passe', () => {
  assert.match(html, /id="signupName"[^>]*disabled/);
  assert.match(html, /id="signupEmail"[^>]*disabled/);
  assert.doesNotMatch(html, /id="signupConcours"/);
  assert.match(html, /id="signupPassword"[^>]*disabled/);
  assert.match(html, /id="signupButton"[^>]*disabled/);
  assert.match(html, /id="resendConfirmationButton"/);
  assert.match(html, /id="passwordRecoveryForm"/);
  assert.match(html, /id="loginEmail"/);
  assert.match(js, /auth\.signUp\(\{email,password/);
  assert.match(js, /auth\.signInWithPassword\(\{email,password/);
  assert.match(js, /auth\.resend\(\{type:'signup'/);
  assert.match(js, /resetPasswordForEmail/);
  assert.match(js, /auth\.updateUser\(\{password\}/);
  assert.match(js, /auth\.verifyOtp\(\{email,token,type:'email'\}/);\n  assert.doesNotMatch(js, /signInWithOtp|type:\s*['\"]sms['\"]/);
  assert.match(js, /allowedProduction/);
});

test('la vitrine propose une demande publique explicite sans prétendre créer un compte', () => {
  const storefront = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../site/public-service-request.js', import.meta.url), 'utf8');
  for (const id of ['publicServiceRequestForm','publicServiceType','publicFullName','publicEmail','publicConsent','publicLeadSource']) assert.match(storefront, new RegExp(`id=\"${id}\"`));
  assert.match(js, /submit-service-request/);
  assert.match(js, /Aucun paiement ni compte n’est confirmé/);
});

test('Auscultation candidat est liée à un identifiant de demande avant le paiement', () => {
  assert.match(html, /id=\"diagnosticRequestForm\"/);
  assert.match(js, /submit-diagnostic/);
  assert.match(js, /diagnostic_request_id/);
  assert.match(js, /option\.disabled = false/);
});

test('le tableau de bord lit désormais le statut de la table inscriptions présente en TEST', () => {
  assert.match(js, /from\('inscriptions'\)/);
  assert.match(js, /from\('announcements'\)/);
  assert.match(js, /candidate-list-service-requests/);
  assert.match(js, /admin-upsert-daily-exercise/);
  assert.match(js, /status === 'approved'/);
  assert.match(html, /id=\"courseCatalog\"/);
});

test('administration contient une file de demandes et une file de validation des inscriptions', () => {
  assert.match(html, /id=\"adminServiceRequestList\"/);
  assert.match(html, /id=\"adminInscriptionList\"/);
  assert.match(html, /id=\"adminPremiumList\"/);
  assert.match(html, /id=\"adminAnnouncementForm\"/);
  assert.match(html, /id=\"adminCourseForm\"/);
  assert.match(html, /id=\"adminLessonForm\"/);
  assert.match(html, /id=\"adminExerciseForm\"/);
  assert.match(js, /admin-list-inscriptions/);
  assert.match(js, /admin-update-inscription/);
});
