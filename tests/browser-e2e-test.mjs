import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const base = process.env.TEST_SITE_URL || 'https://ls-psychopeda27.github.io/ls-psychopeda-portal-test/';
const runId = process.env.GITHUB_RUN_ID || String(Date.now());
const attempt = process.env.GITHUB_RUN_ATTEMPT || '1';
const email = `agnimeladouaikpajb8+lspsy-e2e-${runId}-${attempt}@gmail.com`;
const password = `LSpsy-E2E-${runId}-${attempt}-A9!`;
const out = process.env.E2E_OUTPUT || 'e2e-output';
await fs.mkdir(out, { recursive: true });
const report = { environment: 'TEST', site: base, email, startedAt: new Date().toISOString(), checks: [], errors: [] };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.setDefaultTimeout(20000);
page.on('pageerror', error => report.errors.push(`pageerror: ${error.message}`));
page.on('console', message => { if (message.type() === 'error') report.errors.push(`console: ${message.text()}`); });

async function check(name, fn) {
  try { const detail = await fn(); report.checks.push({ name, status: 'PASS', detail: detail ?? '' }); }
  catch (error) { report.checks.push({ name, status: 'FAIL', detail: error.message }); throw error; }
}

try {
  const homeResponse = await page.goto(base, { waitUntil: 'networkidle' });
  if (!homeResponse || !homeResponse.ok()) throw new Error(`Vitrine TEST inaccessible: HTTP ${homeResponse?.status()}`);
  await page.screenshot({ path: `${out}/vitrine-mobile.png`, fullPage: true });
  await check('Vitrine TEST accessible sur mobile', async () => {
    const dims = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth }));
    if (dims.documentWidth > dims.width + 2) throw new Error(`Débordement horizontal: ${JSON.stringify(dims)}`);
    return JSON.stringify(dims);
  });

  await check('Formulaire public sans téléphone obligatoire', async () => {
    const form = page.locator('#publicServiceRequestForm');
    if (await form.count() !== 1) throw new Error('Formulaire public introuvable.');
    const phoneFields = await form.locator('input[type="tel"], input[id*="phone" i], input[name*="phone" i]').count();
    if (phoneFields) throw new Error(`${phoneFields} champ(s) téléphone présent(s) dans le formulaire public.`);
    for (const id of ['publicFullName','publicEmail','publicConsent','publicRequestSubmit']) {
      if (await page.locator('#'+id).count() !== 1) throw new Error(`Champ manquant: ${id}`);
    }
    return 'Le formulaire public ne demande aucun numéro de téléphone.';
  });

  // Préinscription d'abord : la fonction d'activation exige un dossier d'inscription préalable.
  await page.locator('#publicServiceType').selectOption('registration');
  await page.locator('#publicFullName').fill('Candidat test LS-PSYCHOPEDA');
  await page.locator('#publicEmail').fill(email);
  await page.locator('#publicLeadSource').selectOption('SITE_WEB');
  await page.locator('#publicPathway').selectOption('CAFOP');
  await page.locator('#publicTargetExam').selectOption('CAFOP');
  await page.locator('#publicDiploma').selectOption('BAC');
  await page.locator('#publicPriority').selectOption({ label: 'Français – CAFOP' });
  await page.locator('#publicConsent').check();
  await page.locator('#publicRequestSubmit').click();
  await page.getByText(/Demande enregistrée\. Référence/i).waitFor({ state: 'visible', timeout: 45000 });
  const requestStatus = await page.locator('#publicRequestStatus').innerText();
  await page.screenshot({ path: `${out}/demande-service-mobile.png`, fullPage: true });
  report.serviceRequestStatus = requestStatus;
  await check('Demande de service TEST enregistrée sans téléphone', async () => requestStatus.includes('Demande enregistrée') ? requestStatus : Promise.reject(new Error(requestStatus)));

  const candidateUrl = new URL('espace-candidat.html', base).toString();
  const candidateResponse = await page.goto(candidateUrl, { waitUntil: 'networkidle' });
  if (!candidateResponse || !candidateResponse.ok()) throw new Error(`Espace candidat inaccessible: HTTP ${candidateResponse?.status()}`);
  await page.screenshot({ path: `${out}/espace-candidat-mobile.png`, fullPage: true });
  await check('Formulaire candidat email uniquement', async () => {
    for (const id of ['signupName','signupEmail','signupPassword','signupPassword2','signupButton']) {
      if (await page.locator('#'+id).count() !== 1) throw new Error(`Champ manquant: ${id}`);
    }
    if (await page.locator('#signupConcours').count()) throw new Error('Ancien champ concours encore présent.');
    if (await page.locator('#signupButton').isDisabled()) throw new Error('Formulaire candidat désactivé : configuration Supabase TEST à vérifier.');
    return 'Nom, e-mail, mot de passe et confirmation présents; aucun champ concours/telephone imposé.';
  });

  await page.locator('#signupName').fill('Candidat test LS-PSYCHOPEDA');
  await page.locator('#signupEmail').fill(email);
  await page.locator('#signupPassword').fill(password);
  await page.locator('#signupPassword2').fill(password);
  await page.locator('#signupButton').click();
  await page.getByText(/Compte créé\. Consultez votre boîte e-mail/i).waitFor({ state: 'visible', timeout: 45000 });
  const signupStatus = await page.locator('#signupStatus').innerText();
  await page.screenshot({ path: `${out}/confirmation-attendue-mobile.png`, fullPage: true });
  report.signupStatus = signupStatus;
  await check('Compte candidat TEST créé et confirmation demandée', async () => signupStatus.includes('Compte créé') ? signupStatus : Promise.reject(new Error(signupStatus)));

  await page.setViewportSize({ width: 1365, height: 900 });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${out}/vitrine-desktop.png`, fullPage: true });
  await check('Vitrine TEST accessible sur ordinateur', async () => {
    const dims = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth }));
    if (dims.documentWidth > dims.width + 2) throw new Error(`Débordement horizontal: ${JSON.stringify(dims)}`);
    return JSON.stringify(dims);
  });

  report.emailConfirmation = 'À vérifier dans la boîte Gmail connectée; aucun lien de confirmation n’est journalisé dans les artefacts.';
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ email, serviceRequestStatus: requestStatus, signupStatus, checks: report.checks }, null, 2));
} catch (error) {
  report.errors.push(error.message);
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.error(JSON.stringify(report, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
