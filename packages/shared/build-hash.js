// @ts-check
// Is deze build al groen gemeten?
//
// De job `schermen` meet elk scherm van een cursus in Chromium: bij een volle
// run twintig runners, samen ruim een half uur rekentijd. Vaak verandert er
// aan de cursus niets: een wijziging in de workflow, de planner of een test
// bouwt elke cursus opnieuw, byte voor byte gelijk aan de vorige keer, en mat
// daarna elk scherm opnieuw.
//
// Daarom een vingerafdruk van wat de meting bepaalt: de gebouwde site zoals
// de browser hem laadt, en de meter zelf (het script, de keuze van de
// lessen, de uitzonderingen, de versie van Playwright en dus van Chromium, en
// hoe de workflow het script aanroept). Een deel van `schermen` dat groen was,
// bewaart een merkje onder die vingerafdruk; een volgende run met dezelfde
// vingerafdruk slaat het meten over. Gelijke vingerafdruk, gelijke meting.
//
// Zonder afhankelijkheden: het script draait in CI voordat er iets
// geïnstalleerd is waar het op zou kunnen leunen.

const { createHash } = require('node:crypto');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');

/**
 * Wat de job `build` na de build naast de bestanden zet (comprimeer.mjs).
 * `schermen-direct` bouwt zelf en comprimeert niet; de meting laadt ze niet.
 */
const AFGELEID = /\.(gz|br)$/;

/**
 * Manifesten voor docs-management waar de commit van de build in staat
 * (plugins/build-commit.js). Geen pagina laadt ze, maar ze verschillen bij
 * elke commit; zonder deze lijst was geen build ooit gelijk aan een vorige.
 * De rest van hun inhoud telt wel mee. build-hash.test.ts eist dat elke
 * plugin die `buildCommit` gebruikt hier staat.
 */
const MET_COMMIT = ['effective-settings.json', 'sidebar-manifest.json'];

/**
 * De meter: wat buiten de build bepaalt wat er gemeten wordt en hoe.
 * build-hash.test.ts eist dat alles wat het meetscript uit deze repo laadt
 * erbij staat.
 */
const METER = [
  'scripts/meet-les-tabs.mjs',
  'scripts/meet/build.mjs',
  'scripts/meet/handelingen.mjs',
  'scripts/meet/in-de-pagina.mjs',
  'scripts/meet/opties.mjs',
  'scripts/meet/verslag.mjs',
  'scripts/meet/wachten.mjs',
  'scripts/meet-les-tabs-uitzonderingen.json',
  'packages/shared/meet-selectie.js',
  'packages/shared/sites.js',
  'packages/shared/build-hash.js',
  'scripts/build-hash.mjs',
];

/** De workflow die het meetscript aanroept. */
const WORKFLOW = '.github/workflows/build.yml';

const sha = (/** @type {string | Buffer} */ inhoud) =>
  createHash('sha256').update(inhoud).digest('hex');

/**
 * De inhoud van een manifest zonder de commit van de build.
 *
 * @param {string} rel het pad binnen de build
 * @param {Buffer} inhoud
 * @returns {Buffer | string}
 */
function zonderCommit(rel, inhoud) {
  if (!MET_COMMIT.includes(rel)) return inhoud;
  try {
    const { commit: _commit, dirty: _dirty, ...rest } = JSON.parse(inhoud.toString('utf8'));
    return JSON.stringify(rest);
  } catch {
    // Geen JSON meer: dan telt het bestand zoals het is.
    return inhoud;
  }
}

/**
 * Elk bestand in `map`, als pad met `/`, gesorteerd.
 *
 * @param {string} map
 * @returns {string[]}
 */
function bestandenIn(map) {
  /** @type {string[]} */
  const uit = [];
  const loop = (/** @type {string} */ rel) => {
    for (const e of readdirSync(join(map, rel), { withFileTypes: true })) {
      const pad = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) loop(pad);
      else if (e.isFile()) uit.push(pad);
    }
  };
  loop('');
  // Op de bytes van het pad, niet op de taal van de machine.
  return uit.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * De vingerafdruk van een gebouwde site: elk bestand dat de browser kan
 * laden, met zijn pad en zijn inhoud.
 *
 * @param {string} map de map `build` van de site
 * @returns {string}
 */
function buildHash(map) {
  const h = createHash('sha256');
  for (const rel of bestandenIn(map)) {
    if (AFGELEID.test(rel)) continue;
    h.update(`${rel}\0${sha(zonderCommit(rel, readFileSync(join(map, rel))))}\n`);
  }
  return h.digest('hex');
}

/**
 * De vingerafdruk per groep bestanden: een bestand in de root, of een map op
 * het tweede niveau (`docs/terminal`, `assets/js`). Het script zet dit in het
 * log van de job. Vindt een run geen merkje waar je er een verwachtte, leg
 * dan de lijsten van de twee runs naast elkaar: de groep die verschilt, is
 * waar de build niet gelijk was.
 *
 * @param {string} map de map `build` van de site
 * @returns {[string, string][]} groep en de eerste twaalf tekens van zijn vingerafdruk
 */
function overzicht(map) {
  /** @type {Map<string, import('node:crypto').Hash>} */
  const groepen = new Map();
  for (const rel of bestandenIn(map)) {
    if (AFGELEID.test(rel)) continue;
    const groep = rel.split('/').slice(0, 2).join('/');
    if (!groepen.has(groep)) groepen.set(groep, createHash('sha256'));
    groepen.get(groep)?.update(`${rel}\0${sha(zonderCommit(rel, readFileSync(join(map, rel))))}\n`);
  }
  return [...groepen].map(([groep, h]) => [groep, h.digest('hex').slice(0, 12)]);
}

/**
 * De regels van de workflow die het meetscript aanroepen: met andere vlaggen
 * meet hetzelfde script iets anders.
 *
 * @param {string} workflow de tekst van build.yml
 * @returns {string[]}
 */
function aanroepen(workflow) {
  return workflow
    .split('\n')
    .map((regel) => regel.trim())
    .filter((regel) => regel.includes('meet-les-tabs.mjs') && !regel.startsWith('#'));
}

/**
 * De vingerafdruk van de meter.
 *
 * @param {string} root de root van de repo
 * @returns {string}
 */
function meterHash(root) {
  const h = createHash('sha256');
  for (const rel of METER) {
    h.update(`${rel}\0${sha(readFileSync(join(root, rel)))}\n`);
  }
  // Playwright staat exact in de root (dependabot.test.ts); zijn versie legt
  // de Chromium vast waarmee gemeten wordt.
  const pakket = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const playwright = pakket.devDependencies?.playwright ?? pakket.dependencies?.playwright;
  if (!playwright) throw new Error('playwright staat niet in de root-package.json');
  h.update(`playwright\0${playwright}\n`);
  const workflow = join(root, WORKFLOW);
  for (const regel of existsSync(workflow) ? aanroepen(readFileSync(workflow, 'utf8')) : []) {
    h.update(`aanroep\0${regel}\n`);
  }
  return h.digest('hex');
}

/**
 * De sleutel van het merkje van één deel van `schermen`.
 *
 * @param {object} opties
 * @param {string} opties.os het image van de runner (`ImageOS`): de
 *   lettertypen buiten de site komen daarvan
 * @param {string} opties.site
 * @param {number} opties.deel
 * @param {number} opties.delen
 * @param {string} opties.build buildHash van de site
 * @param {string} opties.meter meterHash
 * @returns {string}
 */
function sleutel({ os, site, deel, delen, build, meter }) {
  const samen = sha(`${build}\n${meter}\n`).slice(0, 32);
  return `schermen-${os}-${site}-${deel}van${delen}-${samen}`;
}

module.exports = {
  AFGELEID,
  MET_COMMIT,
  METER,
  WORKFLOW,
  zonderCommit,
  bestandenIn,
  buildHash,
  overzicht,
  aanroepen,
  meterHash,
  sleutel,
};
