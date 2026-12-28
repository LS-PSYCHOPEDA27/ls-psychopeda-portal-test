import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('bibliothèque admin téléverse dans le bucket privé et insère une ligne document',()=>{
  const html=readFileSync(new URL('../site/espace-candidat.html',import.meta.url),'utf8');
  const js=readFileSync(new URL('../site/candidate-portal.js',import.meta.url),'utf8');
  assert.match(html,/id="adminDocumentForm"/);assert.match(html,/id="documentFile"/);
  assert.match(js,/storage\.from\(premiumDocumentsBucket\)\.upload/);assert.match(js,/from\('documents'\)\.insert/);assert.match(js,/storage\.from\(premiumDocumentsBucket\)\.remove/);
});

test('politiques Storage délèguent les droits aux lignes documents et réservent les mutations aux admins',()=>{
  const sql=readFileSync(new URL('../docs/migrations-local-only/20261209110000_document_library_and_storage_policies.sql',import.meta.url),'utf8');
  assert.match(sql,/exists\(select 1 from public\.documents d where d\.storage_path=objects\.name\)/);
  assert.match(sql,/lsps_premium_documents_admin_insert/);assert.match(sql,/documents_admin_insert/);assert.match(sql,/documents_admin_update/);assert.match(sql,/documents_admin_delete/);
});


test('migration TEST utilise le contrôle commun des rôles candidat pour documents et contenus',()=>{
  const sql=readFileSync(new URL('../supabase/migrations/20261228222206_20261228150000_normalize_candidate_document_access_roles.sql',import.meta.url),'utf8');
  assert.equal((sql.match(/private\\.has_profile_role\\(pr\\.id, 'candidate'\\)/g)||[]).length,2);
  assert.match(sql,/p\\.verified_at IS NOT NULL/);
  assert.match(sql,/HAVING SUM\\(p\\.amount\\) >= 10000/);
  assert.match(sql,/HAVING SUM\\(p\\.amount\\) >= 20000/);
});
