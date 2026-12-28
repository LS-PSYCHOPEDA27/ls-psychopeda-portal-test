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
  assert.match(js, /activate-candidate-account/); assert.match(js, /auth\.signUp/); assert.match(js, /auth\.verifyOtp/); assert.match(js, /activate-candidate-account/);
});

test('le tableau de bord admin est réellement affichable et charge sa file', () => {
  assert.match(js, /\['overview','payments','courses','admin','announcements','support','finance'\]/);
  assert.match(js, /if \(selected === 'admin'\) \{ loadAdminMetrics\(\); loadAdminAdjustments\(\); loadAdminUrgentEngine\(\); loadAdminHomework\(\); loadAdminPayments\(\); loadAdminServiceRequests\(\); loadAdminDiagnosticRequests\(\); loadAdminInscriptions\(\); loadAdminPremiumOptions\(\); loadAdminAnnouncements\(\); loadAdminCourses\(\); loadAdminDailyExercises\(\); loadAdminSupportTickets\(\); loadAdminVideos\(\); \}/);
});

test('la vitrine charge la configuration Supabase du projet TEST uniquement', () => {
  const config = readFileSync(new URL('../site/candidate-config.js', import.meta.url), 'utf8');
  assert.match(html, /candidate-config\.js/);
  const storefront = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  assert.match(storefront, /candidate-config\.js/);
  assert.match(config, /environment:\s*"test"/);
  assert.match(config, /projectRef:\s*"efwkgksgpcwjcjbzwtia"/);
  assert.match(config, /supabaseUrl:\s*"https:\/\/efwkgksgpcwjcjbzwtia\.supabase\.co"/);
  assert.match(config, /publishableKey:\s*"sb_publishable_/);
  assert.match(config, /allowProduction:\s*false/);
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

test('le portail candidat et la préinscription utilisent Supabase Edge, sans dépendance Netlify', () => {
  const portal = readFileSync(new URL('../site/candidate-portal.js', import.meta.url), 'utf8');
  const publicRequest = readFileSync(new URL('../site/public-service-request.js', import.meta.url), 'utf8');
  assert.doesNotMatch(portal, /\.netlify\/functions/);
  assert.doesNotMatch(publicRequest, /\.netlify\/functions/);
  assert.match(portal, /functions\/v1/);
  assert.match(publicRequest, /functions\/v1\/submit-service-request/);
});

test('création de compte par e-mail vérifié et code OTP sans préinscription obligatoire', () => {
  assert.match(html, /id="signupName"[^>]*required/);
  assert.match(html, /id="signupEmail"[^>]*type="email"[^>]*required/);
  assert.match(html, /id="signupPassword"[^>]*minlength="10"[^>]*required/);
  assert.match(html, /id="signupPassword2"[^>]*minlength="10"[^>]*required/);
  assert.match(html, /id="otpPanel"/);
  assert.match(html, /id="otpResendButton"/);
  assert.doesNotMatch(html, /id="signupPhone"|id="loginPhone"/);
  assert.match(js, /auth\.signUp/);
  assert.match(js, /auth\.verifyOtp/);
  assert.match(js, /auth\.resend/);
  assert.match(js, /activate-candidate-account/);
  assert.doesNotMatch(js, /type:'sms'|signInWithOtp\(\{phone/);
  const activation = readFileSync(new URL('../supabase/functions/activate-candidate-account/index.ts', import.meta.url), 'utf8');
  assert.match(activation, /email_confirmed_at/);
  assert.match(activation, /role:"candidate"/);
  assert.match(activation, /access_mode:"active"/);
  assert.doesNotMatch(activation, /candidate_service_requests|inscriptions|payments/);
});

test('la préinscription publique exige un e-mail et ne collecte aucun téléphone', () => {
  const storefront = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../site/public-service-request.js', import.meta.url), 'utf8');
  for (const id of ['publicServiceRequestForm','publicServiceType','publicFullName','publicEmail','publicConsent','publicLeadSource']) assert.ok(storefront.includes('id="' + id + '"'));
  assert.match(storefront, /id="publicEmail"[^>]*required/);
  assert.doesNotMatch(storefront, /id="publicPhone"/);
  assert.match(js, /submit-service-request/);
  assert.match(js, /Aucun paiement ni compte n’est confirmé/);
  assert.doesNotMatch(js, /publicPhone|\.netlify\/functions/);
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
