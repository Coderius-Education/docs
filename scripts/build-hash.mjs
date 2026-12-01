/**
 * De sleutel waaronder een deel van `schermen` zijn merkje bewaart, en of dit
 * deel de hele cursus meet (zie packages/shared/build-hash.js).
 *
 *     node scripts/build-hash.mjs linux --bronnen=changed.json --deel=1/1
 *
 * Schrijft twee regels, voor `$GITHUB_OUTPUT`:
 *
 *     sleutel=schermen-ubuntu24-linux-1van1-<vingerafdruk>
 *     heel=true
 *
 * `heel`: de hele cursus wordt gemeten (heleSite in meet-selectie.js). Alleen
 * dan mag de meting worden overgeslagen en alleen dan komt er een merkje: een
 * deel dat drie gewijzigde lessen mat, zegt niets over de rest, en bij een
 * gewijzigde les controleert het meetscript ook of hij in de build staat.
 *
 * Zonder afhankelijkheden: draait vóór de installatie.
 */

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { buildHash, meterHash, overzicht, sleutel } = require('../packages/shared/build-hash.js');
const { heleSite } = require('../packages/shared/meet-selectie.js');
const { siteDir } = require('../packages/shared/sites.js');

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const argumenten = process.argv.slice(2);
const site = argumenten.find((a) => !a.startsWith('--'));
const optie = (naam) =>
  argumenten.find((a) => a.startsWith(`--${naam}=`))?.slice(naam.length + 3) ?? null;

if (!site) {
  console.error(
    'Gebruik: node scripts/build-hash.mjs <site> [--bronnen=changed.json] [--deel=1/1]',
  );
  process.exit(2);
}

const map = siteDir(site);
const build = join(ROOT, map, 'build');
if (!existsSync(build)) {
  console.error(`Geen build in ${build}. Bouw de site eerst.`);
  process.exit(2);
}

const [deel, delen] = (optie('deel') ?? '1/1').split('/').map(Number);
if (!(deel >= 1 && delen >= deel)) {
  console.error(`--deel=${optie('deel')}: verwacht bijvoorbeeld 2/6`);
  process.exit(2);
}

// Zonder --bronnen meet het script de hele cursus.
const bronnen = optie('bronnen');
const reden = bronnen
  ? heleSite({
      plan: JSON.parse(readFileSync(bronnen, 'utf8')),
      site,
      siteMap: map,
      leesBron: (pad) =>
        existsSync(join(ROOT, pad)) ? readFileSync(join(ROOT, pad), 'utf8') : null,
    })
  : 'geen --bronnen';

const uit = sleutel({
  os: optie('os') ?? process.env.ImageOS ?? process.platform,
  site,
  deel,
  delen,
  build: buildHash(build),
  meter: meterHash(ROOT),
});

console.error(
  reden
    ? `De hele cursus wordt gemeten (${reden}): een groene meting van deze build geldt opnieuw.`
    : 'Alleen de gewijzigde lessen worden gemeten: geen merkje, en niets overslaan.',
);
// Voor wie twee runs naast elkaar legt (overzicht in build-hash.js).
console.error(`De build van ${site}, per groep bestanden:`);
for (const [groep, hash] of overzicht(build)) console.error(`  ${hash}  ${groep}`);
console.error(`De meter: ${meterHash(ROOT).slice(0, 12)}`);
console.log(`sleutel=${uit}`);
console.log(`heel=${reden ? 'true' : 'false'}`);
