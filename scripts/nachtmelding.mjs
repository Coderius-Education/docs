/**
 * Meldt een rode nachtelijke run als issue, en sluit dat bij een groene
 * (de keuze staat in packages/shared/nachtmelding.js).
 *
 *     UITKOMST=failure node scripts/nachtmelding.mjs
 *     UITKOMST=failure node scripts/nachtmelding.mjs --droog
 *
 * `--droog` haalt de issues en de jobs op en zegt wat de melding zou doen,
 * zonder iets te schrijven. Zo draait hij bij een handmatige volle run mee:
 * dan blijkt elke keer dat het ophalen nog werkt, niet pas in een rode nacht.
 *
 * Leest uit de omgeving van de job: GITHUB_TOKEN, GITHUB_REPOSITORY,
 * GITHUB_RUN_ID, GITHUB_SERVER_URL, GITHUB_API_URL en UITKOMST (het resultaat
 * van de check `build`). Zonder afhankelijkheden: geen install nodig.
 */

import { createRequire } from 'node:module';

const { besluit } = createRequire(import.meta.url)('../packages/shared/nachtmelding.js');

const droog = process.argv.includes('--droog');
const {
  GITHUB_TOKEN: token,
  GITHUB_REPOSITORY: repo,
  GITHUB_RUN_ID: runId,
  GITHUB_SERVER_URL: server = 'https://github.com',
  GITHUB_API_URL: api = 'https://api.github.com',
  UITKOMST: uitkomst,
} = process.env;

for (const [naam, waarde] of Object.entries({
  GITHUB_TOKEN: token,
  GITHUB_REPOSITORY: repo,
  GITHUB_RUN_ID: runId,
  UITKOMST: uitkomst,
})) {
  if (!waarde) {
    console.error(`${naam} ontbreekt in de omgeving.`);
    process.exit(2);
  }
}

/**
 * @param {string} pad
 * @param {{ methode?: string, inhoud?: object }} [opties]
 */
async function github(pad, { methode = 'GET', inhoud } = {}) {
  const antwoord = await fetch(`${api}/repos/${repo}${pad}`, {
    method: methode,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'x-github-api-version': '2022-11-28',
      ...(inhoud ? { 'content-type': 'application/json' } : {}),
    },
    body: inhoud ? JSON.stringify(inhoud) : undefined,
  });
  if (!antwoord.ok) {
    throw new Error(`${methode} ${pad}: ${antwoord.status} ${await antwoord.text()}`);
  }
  return antwoord.json();
}

/** Alle pagina's van een lijst (honderd per pagina, hoogstens tien pagina's). */
async function alles(pad, veld) {
  const uit = [];
  for (let pagina = 1; pagina <= 10; pagina += 1) {
    const deel = await github(`${pad}${pad.includes('?') ? '&' : '?'}per_page=100&page=${pagina}`);
    const rijen = veld ? deel[veld] : deel;
    uit.push(...rijen);
    if (rijen.length < 100) break;
  }
  return uit;
}

const issues = await alles('/issues?state=open&creator=github-actions%5Bbot%5D');
const jobs = await alles(`/actions/runs/${runId}/jobs?filter=latest`, 'jobs');
const keuze = besluit({
  uitkomst,
  issues,
  jobs,
  run: `${server}/${repo}/actions/runs/${runId}`,
  datum: new Date().toISOString().slice(0, 10),
});

console.log(
  `De check build: ${uitkomst}. ${issues.length} open issues van de workflow, ${jobs.length} jobs.`,
);
console.log(`Besluit: ${keuze.actie}${keuze.actie === 'niets' ? ` (${keuze.reden})` : ''}`);
if ('tekst' in keuze) console.log(`\n${keuze.tekst}\n`);

if (droog) {
  console.log('Droog: er is niets geschreven.');
} else if (keuze.actie === 'open') {
  const issue = await github('/issues', {
    methode: 'POST',
    inhoud: { title: keuze.titel, body: keuze.tekst },
  });
  console.log(`Issue ${issue.number} geopend: ${issue.html_url}`);
} else if (keuze.actie === 'meld' || keuze.actie === 'sluit') {
  await github(`/issues/${keuze.nummer}/comments`, {
    methode: 'POST',
    inhoud: { body: keuze.tekst },
  });
  if (keuze.actie === 'sluit') {
    await github(`/issues/${keuze.nummer}`, {
      methode: 'PATCH',
      inhoud: { state: 'closed', state_reason: 'completed' },
    });
  }
  console.log(`Issue ${keuze.nummer}: ${keuze.actie === 'sluit' ? 'gesloten' : 'aangevuld'}.`);
}
