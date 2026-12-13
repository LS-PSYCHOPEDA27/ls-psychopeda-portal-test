import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const base = process.env.TEST_SITE_URL || 'https://ls-psychopeda27.github.io/ls-psychopeda-portal-test/';
const out = process.env.E2E_OUTPUT || 'e2e-output';
await fs.mkdir(out, { recursive: true });

const report = {
  environment: 'TEST',
  mode: 'READ_ONLY',
  site: base,
  startedAt: new Date().toISOString(),
  checks: [],
  blockedWriteRequests: [],
  errors: []
};

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.setDefaultTimeout(20000);

// Défense en profondeur : aucune méthode réseau susceptible d'écrire n'est autorisée.
await context.route('**/*', async route => {
  const request = route.request();
  const method = request.method().toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    report.blockedWriteRequests.push({ method, url: request.url() });
    await route.abort('blockedbyclient');
    return;
  }
  await route.continue();
});

// Neutralise les soumissions HTML avant les gestionnaires de la page.
await page.addInitScript(() => {
  document.addEventListener('submit', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  document.addEventListener('click', event => {
    const submitter = event.target?.closest?.('button[type="submit"], input[type="submit"]');
    if (submitter) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
});

page.on('pageerror', error => report.errors.push(`pageerror: ${error.message}`));
page.on('console', message => {
  if (message.type() === 'error') report.errors.push(`console: ${message.text()}`);
});

async function check(name, fn) {
  try {
    const detail = await fn();
    report.checks.push({ name, status: 'PASS', detail: detail ?? '' });
  } catch (error) {
    report.checks.push({ name, status: 'FAIL', detail: error.message });
    throw error;
  }
}

async function checkResponsive(name, expectedWidth) {
  const dims = await page.evaluate(() => ({
    width: innerWidth,
    documentWidth: document.documentElement.scrollWidth
  }));
  if (dims.width !== expectedWidth) {
    throw new Error(`Largeur ${name} incorrecte : attendue ${expectedWidth}px, obtenue ${dims.width}px.`);
  }
  if (dims.documentWidth > dims.width + 2) {
    throw new Error(`Débordement horizontal : ${JSON.stringify(dims)}`);
  }
  return JSON.stringify(dims);
}

try {
  const homeResponse = await page.goto(base, { waitUntil: 'networkidle' });
  if (!homeResponse || !homeResponse.ok()) {
    throw new Error(`Vitrine TEST inaccessible : HTTP ${homeResponse?.status()}`);
  }

  await check('Vitrine TEST chargée sur mobile', () => checkResponsive('mobile', 390));
  await check('Contenu et navigation principaux visibles', async () => {
    const title = await page.title();
    const heading = await page.locator('h1').first().innerText();
    const links = await page.locator('nav a, .nav a, a[href]').count();
    if (!title || !heading || links < 1) throw new Error('Titre, titre principal ou navigation introuvable.');
    return `${title} — ${heading.trim()} — ${links} liens`;
  });
  await check('Formulaire public inspecté sans soumission', async () => {
    const form = page.locator('#publicServiceRequestForm');
    if (await form.count() !== 1) throw new Error('Formulaire public introuvable.');
    for (const id of ['publicServiceType', 'publicFullName', 'publicEmail', 'publicConsent', 'publicRequestSubmit']) {
      if (await page.locator('#' + id).count() !== 1) throw new Error(`Élément manquant : ${id}`);
    }
    const phoneFields = await form.locator('input[type="tel"], input[id*="phone" i], input[name*="phone" i]').count();
    if (phoneFields) throw new Error(`${phoneFields} champ(s) téléphone présent(s) dans le formulaire public.`);
    const submitType = await page.locator('#publicRequestSubmit').getAttribute('type');
    if (submitType !== 'submit') throw new Error('Bouton de demande public inattendu.');
    return 'Champs requis présents, aucun téléphone; bouton non cliqué et formulaire non envoyé.';
  });

  await page.screenshot({ path: `${out}/vitrine-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.reload({ waitUntil: 'networkidle' });
  await check('Vitrine TEST sans débordement sur ordinateur', () => checkResponsive('desktop', 1365));
  await page.screenshot({ path: `${out}/vitrine-desktop.png`, fullPage: true });

  // Revenir explicitement à la largeur mobile avant d'ouvrir l'espace candidat.
  await page.setViewportSize({ width: 390, height: 844 });
  const candidateUrl = new URL('espace-candidat.html', base).toString();
  const candidateResponse = await page.goto(candidateUrl, { waitUntil: 'networkidle' });
  if (!candidateResponse || !candidateResponse.ok()) {
    throw new Error(`Espace candidat TEST inaccessible : HTTP ${candidateResponse?.status()}`);
  }
  await check('Formulaires de connexion et de création de compte visibles', async () => {
    for (const id of ['loginForm', 'loginEmail', 'loginPassword', 'signupForm', 'signupName', 'signupEmail', 'signupPassword', 'signupPassword2', 'signupButton']) {
      if (await page.locator('#' + id).count() !== 1) throw new Error(`Élément candidat manquant : ${id}`);
    }
    const fields = await page.evaluate(() => ({
      emailType: document.querySelector('#signupEmail')?.type,
      passwordType: document.querySelector('#signupPassword')?.type,
      confirmationType: document.querySelector('#signupPassword2')?.type,
      phoneFields: document.querySelectorAll('#signupForm input[type="tel"]').length,
      required: ['signupName', 'signupEmail', 'signupPassword', 'signupPassword2']
        .every(id => document.querySelector('#' + id)?.required)
    }));
    if (fields.emailType !== 'email' || fields.passwordType !== 'password' || fields.confirmationType !== 'password') {
      throw new Error(`Types de champs inattendus : ${JSON.stringify(fields)}`);
    }
    if (fields.phoneFields || !fields.required) throw new Error(`Contrat du formulaire candidat non respecté : ${JSON.stringify(fields)}`);
    return 'Nom, e-mail, mot de passe et confirmation vérifiés; aucun téléphone; aucune création de compte.';
  });

  await check('Configuration navigateur strictement raccordée à Supabase TEST', async () => {
    const config = await page.evaluate(() => window.LS_PSYCHOPEDA_CANDIDATE_CONFIG || null);
    if (!config || config.environment !== 'test' || config.projectRef !== 'efwkgksgpcwjcjbzwtia') {
      throw new Error(`Configuration inattendue : ${JSON.stringify(config)}`);
    }
    if (config.supabaseUrl !== 'https://efwkgksgpcwjcjbzwtia.supabase.co' || !config.publishableKey || config.allowProduction !== false) {
      throw new Error('URL, clé publishable ou verrou PRODUCTION incorrect.');
    }
    return 'Projet TEST exact; URL correspondante; clé publishable présente; accès PRODUCTION interdit.';
  });
  await check('Connexion et création de compte activées sans identifiant téléphone', async () => {
    const state = await page.evaluate(() => ({
      loginEnabled: !document.querySelector('#loginEmail')?.disabled && !document.querySelector('#loginPassword')?.disabled,
      signupEnabled: ['signupName','signupEmail','signupPassword','signupPassword2','signupButton'].every(id => !document.getElementById(id)?.disabled),
      phoneFields: document.querySelectorAll('#loginForm input[type="tel"], #signupForm input[type="tel"]').length
    }));
    if (!state.loginEnabled || !state.signupEnabled || state.phoneFields) {
      throw new Error(`État des formulaires incorrect : ${JSON.stringify(state)}`);
    }
    return 'Connexion et création de compte activées; aucun champ téléphone.';
  });
  await check('Formulaire de validation OTP e-mail présent', async () => {
    const state = await page.evaluate(() => ({
      form: !!document.querySelector('#emailOtpForm'),
      addressType: document.querySelector('#emailOtpAddress')?.type,
      codeInputMode: document.querySelector('#emailOtpCode')?.getAttribute('inputmode'),
      codePattern: document.querySelector('#emailOtpCode')?.getAttribute('pattern'),
      submit: !!document.querySelector('#emailOtpSubmit')
    }));
    if (!state.form || state.addressType !== 'email' || state.codeInputMode !== 'numeric' || state.codePattern !== '[0-9]{6}' || !state.submit) {
      throw new Error(`Formulaire OTP e-mail incorrect : ${JSON.stringify(state)}`);
    }
    return 'Adresse e-mail et code à 6 chiffres; aucune vérification ni soumission effectuée.';
  });
  await check('Navigation et affichage mobile de l’espace candidat', () => checkResponsive('candidate mobile', 390));
  await page.screenshot({ path: `${out}/espace-candidat-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.reload({ waitUntil: 'networkidle' });
  await check('Espace candidat sans débordement sur ordinateur', () => checkResponsive('candidate desktop', 1365));
  await page.screenshot({ path: `${out}/espace-candidat-desktop.png`, fullPage: true });

  if (report.blockedWriteRequests.length) {
    throw new Error(`Des tentatives réseau d’écriture ont été bloquées : ${report.blockedWriteRequests.length}. Voir le rapport.`);
  }

  report.finishedAt = new Date().toISOString();
  await fs.writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.errors.push(error.message);
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
  console.error(JSON.stringify(report, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
