/**
 * De plan-job van CI: wat raakt deze wijziging, en wat hoeft dus te draaien?
 * De beslissingen zelf staan in packages/shared/wijzigingen.js (getest); dit
 * script haalt alleen de invoer op bij git en pnpm, en geeft de uitkomst door.
 *
 *     node scripts/wijzigingen.mjs plan --base <sha> [--uit changed.json]
 *     node scripts/wijzigingen.mjs plan --volledig [--reden nightly]
 *
 * `plan` vergelijkt de werkmap met de merge-base van <sha> en HEAD
 * (`git diff -U0`), en vraagt pnpm welke packages geraakt zijn
 * (`--filter "...[<base>]"`: gewijzigd, plus alles wat ervan afhangt). Zonder
 * bruikbare base (eerste push, base = 000…, base niet in de geschiedenis)
 * draait alles. In GitHub Actions schrijft hij ook de job-outputs en een
 * samenvatting.
 *
 * Hulpcommando's voor de jobs, elk met het pad van changed.json:
 *
 *     vitest <changed.json>     argumenten voor vitest
 *     typecheck <changed.json>  --filter-argumenten voor pnpm (leeg: niets)
 *     cspell <changed.json>     de lespagina's om te spellen, één per regel
 *     filter <changed.json>     stdin `pad:regel:kolom - …` → alleen regels
 *                               die op een gewijzigde regel vallen
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const {
  plan,
  ciKeuze,
  parseDiff,
  binnenWijziging,
  volledigOpNamen,
  blokkenNodig,
  cursussenMetTabbladen,
  workspaceAfhankelijkheden,
  lesGewicht,
  schermenMatrix,
  schermenDirect,
  voorraadSites,
  voorraadTegelijk,
} = require('../packages/shared/wijzigingen.js');
const { docsMappen } = require('../packages/shared/meet-selectie.js');
const { alleSiteMappen } = require('../packages/shared/sites.js');

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const posix = (p) => p.split('\\').join('/');

function git(...args) {
  // stderr opvangen: een base die niet bestaat is een verwachte uitkomst
  // (dan draait alles), geen "fatal:" in het log.
  return execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function pnpmMappen(...filter) {
  const uit = execFileSync('pnpm', [...filter, 'ls', '--depth', '-1', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  return JSON.parse(uit || '[]')
    .map((p) => posix(relative(ROOT, p.path)))
    .filter((d) => d !== '');
}

const OVERSLAAN = new Set(['node_modules', 'build', '.docusaurus', '__fixtures__', '.svelte-kit']);

function testBestanden(map) {
  const uit = [];
  let items = [];
  try {
    items = readdirSync(map, { withFileTypes: true });
  } catch {
    return uit;
  }
  for (const item of items) {
    if (OVERSLAAN.has(item.name)) continue;
    const pad = join(map, item.name);
    if (item.isDirectory()) uit.push(...testBestanden(pad));
    else if (/\.test\.tsx?$/.test(item.name)) uit.push(pad);
  }
  return uit;
}

/** De base om tegen te vergelijken, of een reden om alles te draaien. */
function kiesBase(base) {
  if (!base || /^0+$/.test(base)) return { reden: 'geen base (eerste push of handmatig)' };
  try {
    git('cat-file', '-e', `${base}^{commit}`);
  } catch {
    return { reden: `base ${base.slice(0, 12)} staat niet in de geschiedenis` };
  }
  try {
    return { base: git('merge-base', base, 'HEAD').trim() };
  } catch {
    return { reden: `geen merge-base met ${base.slice(0, 12)}` };
  }
}

function maakPlan(opties) {
  const sites = alleSiteMappen();
  const alleMappen = pnpmMappen('-r');
  const tests = [...testBestanden(join(ROOT, 'packages')), ...testBestanden(join(ROOT, 'sites'))]
    .map((pad) => ({ pad: posix(relative(ROOT, pad)), tekst: readFileSync(pad, 'utf8') }))
    .sort((a, b) => a.pad.localeCompare(b.pad));

  let volledig = opties.volledig;
  let reden = opties.reden ?? '';
  let base = null;
  if (!volledig) {
    const keuze = kiesBase(opties.base);
    if (keuze.base) base = keuze.base;
    else {
      volledig = true;
      reden = keuze.reden;
    }
  }

  // Eerst alleen de namen: raakt de wijziging iets globaals, of is hij zo groot
  // dat regel-voor-regel niets meer scheelt, dan draait alles. Zo lezen we de
  // -U0-diff van een grote verhuizing (duizenden bestanden) nooit in.
  if (base) {
    const namen = git('diff', '--name-only', '--no-renames', '--no-ext-diff', base)
      .split('\n')
      .filter(Boolean);
    const waarom = volledigOpNamen(namen);
    if (waarom) {
      volledig = true;
      reden = waarom;
      base = null;
    }
  }

  let bestanden = /** @type {import('../packages/shared/wijzigingen.js').Bestanden} */ ({});
  let geraakt = [];
  if (base) {
    bestanden = parseDiff(git('diff', '-U0', '--no-color', '--no-renames', '--no-ext-diff', base));
    geraakt = pnpmMappen('--filter', `...[${base}]`);
  }
  // De cursussen met les-tabbladen: hun schermen meet de job `schermen`.
  const metTabbladen = cursussenMetTabbladen(sites, (dir) => {
    const config = join(ROOT, dir, 'docusaurus.config.ts');
    return existsSync(config) ? readFileSync(config, 'utf8') : null;
  });
  // Waar elk van die cursussen van afhangt: een gewijzigd bestand daarin
  // laat de job `schermen` de hele cursus meten.
  const pakketten = workspacePakketten(alleMappen);
  const afhankelijkheden = Object.fromEntries(
    sites
      .filter(({ id }) => metTabbladen.includes(id))
      .map(({ id, dir }) => [id, workspaceAfhankelijkheden(pakketten, dir)]),
  );
  return plan({
    bestanden,
    geraakt,
    alleMappen,
    sites,
    tests,
    volledig,
    reden,
    base,
    metTabbladen,
    afhankelijkheden,
  });
}

/** { dir: { naam, deps } } voor elk workspace-package, zoals in site-hash.mjs. */
function workspacePakketten(mappen) {
  /** @type {Record<string, { naam: string, deps: string[] }>} */
  const uit = {};
  for (const dir of mappen) {
    const pkg = JSON.parse(readFileSync(join(ROOT, dir, 'package.json'), 'utf8'));
    const deps = Object.entries({
      ...pkg.dependencies,
      ...pkg.devDependencies,
      ...pkg.peerDependencies,
    })
      .filter(([, versie]) => String(versie).startsWith('workspace:'))
      .map(([naam]) => naam);
    uit[dir] = { naam: pkg.name, deps };
  }
  return uit;
}

/**
 * Het aantal lespagina's (.md en .mdx) in de docs-mappen van een site, elk
 * gewogen naar wat het meten kost (lesGewicht): een pagina zonder tabbladen
 * telt voor een kwart.
 */
function lesAantal(dir) {
  const config = join(ROOT, dir, 'docusaurus.config.ts');
  const mappen = existsSync(config) ? docsMappen(readFileSync(config, 'utf8')) : ['docs'];
  const tel = (map) => {
    let n = 0;
    let items = [];
    try {
      items = readdirSync(map, { withFileTypes: true });
    } catch {
      return 0;
    }
    for (const item of items) {
      if (item.isDirectory()) n += tel(join(map, item.name));
      else if (/\.mdx?$/.test(item.name))
        n += lesGewicht(readFileSync(join(map, item.name), 'utf8'));
    }
    return n;
  };
  return Math.ceil(mappen.reduce((som, m) => som + tel(join(ROOT, dir, m)), 0));
}

/** De matrix van de job `schermen` (schermenMatrix in wijzigingen.js). */
function schermenVan(p) {
  const sites = alleSiteMappen().filter(({ id }) => p.schermen.sites.includes(id));
  return schermenMatrix(p, {
    siteMappen: Object.fromEntries(sites.map(({ id, dir }) => [id, dir])),
    lesAantallen: Object.fromEntries(sites.map(({ id, dir }) => [id, lesAantal(dir)])),
    leesBron: (pad) => (existsSync(join(ROOT, pad)) ? '' : null),
  });
}

function outputs(p) {
  const matrix = schermenVan(p);
  const direct = schermenDirect(p, matrix);
  const regels = {
    volledig: p.volledig,
    sites: JSON.stringify(p.sites),
    ongewijzigd: JSON.stringify(p.ongewijzigd),
    build: p.sites.length > 0,
    ...p.jobs,
    typecheck: p.pakketten.length > 0,
    ...Object.fromEntries(Object.entries(p.runners).map(([n, r]) => [n, r.draaien])),
    blokken: blokkenNodig(p),
    // Per cursus één of meer delen: { site, deel, delen } (schermenMatrix).
    schermen: JSON.stringify(matrix),
    // Ook de cursussen die `schermen` uit de cache meet (voorraadSites).
    voorraad: JSON.stringify(voorraadSites(p)),
    // Hoeveel daarvan tegelijk: wat er op de runners over is (voorraadTegelijk).
    tegelijk: voorraadTegelijk(p, matrix),
    // Wie meet: de job `schermen` (na de builds) of, als de builds en de
    // delen samen op de runners passen, `schermen-direct` (meteen na het
    // plan). Nooit allebei.
    meten: p.schermen.sites.length > 0 && !direct,
    direct,
  };
  return Object.entries(regels).map(([k, v]) => `${k}=${v}`);
}

/** Welke cursussen `schermen` meet, en in hoeveel delen. */
function schermenTekst(p) {
  const delen = new Map(schermenVan(p).map((r) => [r.site, r.delen]));
  if (delen.size === 0) return 'niets te meten';
  const wat = [...delen].map(([site, n]) => (n > 1 ? `${site} in ${n} delen` : site)).join(', ');
  return schermenDirect(p, schermenVan(p)) ? `${wat} (direct, zonder op de build te wachten)` : wat;
}

function samenvatting(p) {
  const ja = (b) => (b ? 'ja' : '—');
  const runners = Object.entries(p.runners)
    .map(
      ([n, r]) => `| ${n} | ${ja(r.draaien)} | ${r.alles ? 'alle blokken' : 'geraakte blokken'} |`,
    )
    .join('\n');
  return [
    '## Plan',
    '',
    p.volledig
      ? `Volledige run: ${p.reden}.`
      : `Vergeleken met \`${p.base?.slice(0, 12)}\`: ${Object.keys(p.bestanden).length} bestanden gewijzigd.`,
    '',
    `Te bouwen: ${p.sites.length ? p.sites.join(', ') : 'geen'}. Uit de cache voor cross-links: ${
      p.ongewijzigd.length ? p.ongewijzigd.join(', ') : 'geen'
    }.`,
    '',
    `Tests: ${p.vitest.alles ? 'alle' : `${p.vitest.bestanden.length} bestanden (vitest related)`}. Tekst: ${
      p.tekst.alles ? 'alle lespagina’s' : `${p.tekst.bestanden.length} lespagina’s`
    }.`,
    '',
    `Schermen: ${schermenTekst(p)}.`,
    '',
    '| Runner | Draait | Wat |',
    '| --- | --- | --- |',
    runners,
    '',
  ].join('\n');
}

function lees(pad) {
  return JSON.parse(readFileSync(pad, 'utf8'));
}

const [opdracht, ...rest] = process.argv.slice(2);
const optie = (naam) => {
  const i = rest.indexOf(naam);
  return i === -1 ? undefined : rest[i + 1];
};

switch (opdracht) {
  case 'plan': {
    // --ci: de gebeurtenis van GitHub beslist (ciKeuze). De jobs `plan` en
    // `test` roepen dit allebei aan, met dezelfde omgeving, en krijgen dus
    // hetzelfde plan.
    const keuze = rest.includes('--ci')
      ? ciKeuze({
          event: process.env.EVENT ?? '',
          volledig: process.env.VOLLEDIG === 'true',
          base: process.env.BASE ?? '',
          ref: process.env.GITHUB_REF ?? '',
          gekozen: process.env.BASE_GEKOZEN ?? '',
        })
      : {
          base: optie('--base'),
          volledig: rest.includes('--volledig'),
          reden: optie('--reden'),
        };
    const p = maakPlan(keuze);
    const uit = optie('--uit') ?? 'changed.json';
    writeFileSync(uit, `${JSON.stringify(p, null, 2)}\n`);
    const regels = outputs(p);
    console.log(regels.join('\n'));
    console.log(`\n${samenvatting(p)}`);
    if (process.env.GITHUB_OUTPUT)
      appendFileSync(process.env.GITHUB_OUTPUT, `${regels.join('\n')}\n`);
    // --stil: de samenvatting staat al bij de job `plan`.
    if (process.env.GITHUB_STEP_SUMMARY && !rest.includes('--stil'))
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, samenvatting(p));
    break;
  }
  case 'vitest': {
    const p = lees(rest[0]);
    if (p.volledig || p.vitest.alles) console.log('run');
    else console.log(['related', '--run', '--passWithNoTests', ...p.vitest.bestanden].join(' '));
    break;
  }
  case 'typecheck': {
    const p = lees(rest[0]);
    console.log(p.pakketten.map((d) => `--filter ./${d}`).join(' '));
    break;
  }
  case 'cspell': {
    const p = lees(rest[0]);
    console.log(p.tekst.bestanden.join('\n'));
    break;
  }
  case 'filter': {
    // cspell meldt "pad:regel:kolom - Unknown word (x)". Andere regels (de
    // samenvatting) gaan ongewijzigd door; afsluitcode 1 als er een melding
    // overblijft.
    const p = lees(rest[0]);
    let over = 0;
    for (const regel of readFileSync(0, 'utf8').split('\n')) {
      const m = regel.match(/^(.+?):(\d+):(\d+) - /);
      if (!m) continue;
      if (!binnenWijziging(p, posix(m[1]), Number(m[2]))) continue;
      console.log(regel);
      over += 1;
    }
    process.exitCode = over > 0 ? 1 : 0;
    break;
  }
  default:
    console.error('gebruik: node scripts/wijzigingen.mjs plan|vitest|typecheck|cspell|filter …');
    process.exit(2);
}
