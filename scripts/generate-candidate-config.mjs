import {writeFile} from 'node:fs/promises';
import {buildCandidateConfig} from './candidate-config-builder.mjs';
const config=buildCandidateConfig(process.env);
const source=`// Généré au build GitHub Actions / GitHub Pages. Contient uniquement l'URL et la clé publishable du client.\nwindow.LS_PSYCHOPEDA_CANDIDATE_CONFIG = ${JSON.stringify(config,null,2)};\n`;
await writeFile(new URL('../site/candidate-config.js',import.meta.url),source,'utf8');
process.stdout.write(`Configuration navigateur générée : ${config.environment} (${config.projectRef||'déconnecté'}).\n`);
