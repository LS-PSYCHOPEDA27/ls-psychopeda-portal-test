export const TEST_PROJECT_REF='efwkgksgpcwjcjbzwtia';
export const PRODUCTION_PROJECT_REF='gsjuduwnqnrpaxrekiwc';

export function buildCandidateConfig(env={}){
  const environment=String(env.SUPABASE_ENVIRONMENT||'preview').trim().toLowerCase();
  const publicSiteUrl=String(env.PUBLIC_SITE_URL||'').trim();
  if(environment==='preview')return{environment:'preview',projectRef:'',supabaseUrl:'',publishableKey:'',paymentProofBucket:'payment-proofs',premiumDocumentsBucket:'premium-documents',allowProduction:false};
  let site;
  try{site=new URL(publicSiteUrl);}catch{throw new Error('PUBLIC_SITE_URL doit être une URL HTTPS valide.');}
  if(site.protocol!=='https:'&&site.hostname!=='localhost')throw new Error('Le site public doit utiliser HTTPS.');
  const supabaseUrl=String(env.PUBLIC_SUPABASE_URL||'').trim().replace(/\/$/,'');
  const publishableKey=String(env.PUBLIC_SUPABASE_PUBLISHABLE_KEY||'').trim();
  const projectRef=String(env.SUPABASE_PROJECT_REF||'').trim();
  const defaultPaymentBucket=environment==='production'?'ls-payment-proofs':'payment-proofs';
  const defaultPremiumBucket=environment==='production'?'ls-premium':'premium-documents';
  const paymentProofBucket=String(env.PUBLIC_PAYMENT_PROOF_BUCKET||defaultPaymentBucket).trim();
  const premiumDocumentsBucket=String(env.PUBLIC_PREMIUM_DOCUMENTS_BUCKET||defaultPremiumBucket).trim();
  if(!/^[a-z0-9][a-z0-9_-]{1,61}[a-z0-9]$/.test(paymentProofBucket)||!/^[a-z0-9][a-z0-9_-]{1,61}[a-z0-9]$/.test(premiumDocumentsBucket))throw new Error('Les noms des buckets Storage publics sont invalides.');
  if(!supabaseUrl||!publishableKey)throw new Error('PUBLIC_SUPABASE_URL et PUBLIC_SUPABASE_PUBLISHABLE_KEY sont obligatoires pour un environnement connecté.');
  if(environment==='test'&&projectRef!==TEST_PROJECT_REF)throw new Error('Le mode test exige le projet LS-PSYCHOPEDA-TEST exact.');
  if(environment==='production'&&projectRef!==PRODUCTION_PROJECT_REF)throw new Error('Le mode production exige le projet Supabase PRODUCTION exact.');
  const expectedUrl=`https://${projectRef}.supabase.co`;
  if(supabaseUrl!==expectedUrl)throw new Error('PUBLIC_SUPABASE_URL ne correspond pas au ref du projet déclaré.');
  if(!(publishableKey.startsWith('sb_publishable_')||publishableKey.startsWith('eyJ')))throw new Error('La clé navigateur doit être une clé publishable/anon, jamais une clé secrète.');
  if(environment==='test'){
    const isDedicatedTestPages =
      site.hostname === 'ls-psychopeda27.github.io' &&
      site.pathname.replace(/\/$/, '').endsWith('/ls-psychopeda-portal-test');
    if (!/(test|deploy-preview|localhost)/i.test(site.hostname) && !isDedicatedTestPages) {
      throw new Error('Le mode test est interdit sur un domaine public de production. Utilisez le domaine GitHub Pages TEST dédié.');
    }
    return{environment:'test',projectRef,supabaseUrl,publishableKey,paymentProofBucket,premiumDocumentsBucket,allowProduction:false};
  }
  if(environment==='production'){
    if(env.ALLOW_PRODUCTION_PUBLIC_CLIENT!=='true'||env.CONFIRM_PRODUCTION_PUBLIC_CLIENT!=='I_CONFIRM_REAL_CANDIDATES_USE_PRODUCTION')throw new Error('La connexion publique de production exige les deux confirmations explicites.');
    return{environment:'production',projectRef,supabaseUrl,publishableKey,paymentProofBucket,premiumDocumentsBucket,allowProduction:true};
  }
  throw new Error('SUPABASE_ENVIRONMENT doit être preview, test ou production.');
}
