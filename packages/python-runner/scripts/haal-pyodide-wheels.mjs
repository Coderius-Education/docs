// Haalt de wheels van één Pyodide-pakket plus alles waar het van afhangt naar
// static/pyodide/ van de aanroepende site.
//
// De runtime zelf komt bij start en build uit node_modules
// (packages/shared/config/pyodide-runtime.js). Maar de npm-package van Pyodide
// bevat alléén de runtime, in geen enkele versie een wheel. Een site die matplotlib
// of een ander pakket zelf wil serveren — want anders valt loadPackage terug op
// de CDN die zo'n map juist vermijdt — moet die wheels apart ophalen. Dat is
// tot nu toe met de hand gebeurd, en daardoor liep de matplotlib-set van
// algorithms jaren achter op de runtime ernaast.
//
// Gebruik vanuit een site:
//   node ../../packages/python-runner/scripts/haal-pyodide-wheels.mjs matplotlib
//   ... --toon        laat alleen zien wat er opgehaald zou worden
//   ... --basis <url> ander adres dan de standaard-CDN (mirror, eigen kopie)
//   ... --opruimen    haal ook de wheels weg die niet meer bij de keten horen
//                     (die van de vorige Pyodide-versie)
//
// Een pakket dat niet in de distributie van Pyodide zit maar wel puur Python
// is (python-multipart, sqlitedict), komt van PyPI: de site noemt het in
// `pyodide-pypi.json` naast zijn package.json, met de versie, de bestandsnaam
// en de sha256. Dit script haalt dat bestand op bij PyPI en legt het tegen die
// sha256; een bestand met een andere inhoud komt er niet in. Een nieuwe versie
// is dus een bewuste wijziging van dat bestand. Heeft PyPI alleen de bron van
// een pakket (sqlitedict), dan noemt de regel die bron met haar sha256 en het
// bestand erin (`bron`): het script haalt dat ene bestand eruit. Een
// `.tar.gz` naast de wheels kan niet: de service worker en de compressie
// lezen elke `.gz` als de gecomprimeerde kopie van een ander bestand.
//
// Een wheel die er al staat met de goede checksum wordt niet opnieuw
// opgehaald, dus het script mag vaker draaien. De workflow pyodide-wheels doet
// dat na elke wijziging van de Pyodide-versie (catalog, lockfile), want
// cdn.jsdelivr.net is niet overal bereikbaar.
//
// De versies en checksums komen uit de pyodide-lock.json van de geïnstalleerde
// pyodide, dus je krijgt precies de wheels die bij díe runtime horen. Elk
// bestand wordt na het ophalen tegen zijn sha256 uit dat lock-bestand gelegd.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const toonAlleen = args.includes('--toon');
const opruimen = args.includes('--opruimen');
const basisIndex = args.indexOf('--basis');
// Let op de -1: staat er geen --basis, dan mag index 0 niet worden weggefilterd
// als "de waarde erachter" — dat is juist de pakketnaam.
const basisWaardeIndex = basisIndex === -1 ? -1 : basisIndex + 1;
const pakketten = args.filter((a, i) => !a.startsWith('--') && i !== basisWaardeIndex);

if (pakketten.length === 0) {
  console.error('Geef minstens één pakketnaam op, bijvoorbeeld: matplotlib');
  process.exit(1);
}

const siteRoot = process.cwd();
const require = createRequire(join(siteRoot, 'package.json'));

let pyodideMap;
try {
  pyodideMap = dirname(require.resolve('pyodide/package.json'));
} catch {
  console.error(`Kan 'pyodide' niet vinden vanuit ${siteRoot}.`);
  console.error('Voeg pyodide toe als devDependency en draai `pnpm install`.');
  process.exit(1);
}

const versie = JSON.parse(readFileSync(join(pyodideMap, 'package.json'), 'utf8')).version;
const lock = JSON.parse(readFileSync(join(pyodideMap, 'pyodide-lock.json'), 'utf8'));
const basis =
  basisIndex === -1
    ? `https://cdn.jsdelivr.net/pyodide/v${versie}/full/`
    : args[basisIndex + 1].replace(/\/?$/, '/');

// De hele keten, niet alleen het gevraagde pakket: matplotlib zonder numpy of
// pillow importeert niet.
// De lock noemt een pakket in `depends` soms anders dan onder zijn sleutel:
// pydantic hangt af van `pydantic_core`, en dat staat er als `pydantic-core`.
// Pyodide maakt de namen zelf gelijk (kleine letters, - voor _ en .); zonder
// dat stopte dit script bij fastapi op "kent geen pakket 'pydantic_core'".
const gelijk = (naam) => naam.toLowerCase().replace(/[-_.]+/g, '-');

const nodig = new Set();
const todo = [...pakketten];
while (todo.length > 0) {
  const naam = gelijk(todo.pop());
  if (nodig.has(naam)) continue;
  const pakket = lock.packages[naam];
  if (!pakket) {
    console.error(`Pyodide ${versie} kent geen pakket '${naam}'.`);
    process.exit(1);
  }
  nodig.add(naam);
  todo.push(...(pakket.depends ?? []));
}

// Wat de site van PyPI wil, met de checksum erbij.
const pypiLijst = join(siteRoot, 'pyodide-pypi.json');
const vanPypi = existsSync(pypiLijst) ? JSON.parse(readFileSync(pypiLijst, 'utf8')) : [];
for (const p of vanPypi) {
  const som = /^[0-9a-f]{64}$/;
  const heel =
    p.naam &&
    p.versie &&
    /^[\w.-]+$/.test(p.bestand ?? '') &&
    !/\.(gz|br)$/.test(p.bestand) &&
    som.test(p.sha256 ?? '') &&
    (!p.bron || (p.bron.bestand && p.bron.lid && som.test(p.bron.sha256 ?? '')));
  if (!heel) {
    console.error(`pyodide-pypi.json: deze regel klopt niet: ${JSON.stringify(p)}`);
    process.exit(1);
  }
}

const dest = join(siteRoot, 'static', 'pyodide');
console.log(`Pyodide ${versie} (Python ${lock.info.python}), ${nodig.size} wheels:`);
for (const naam of [...nodig].sort()) {
  console.log(`  ${lock.packages[naam].file_name}`);
}
console.log(`\nvanaf ${basis}`);
console.log(`naar  ${dest}`);
if (vanPypi.length > 0) {
  console.log(`\nvan PyPI (pyodide-pypi.json), ${vanPypi.length}:`);
  for (const p of vanPypi) console.log(`  ${p.bestand}`);
}

if (toonAlleen) {
  console.log('\n--toon stond aan; er is niets opgehaald.');
  process.exit(0);
}

if (!existsSync(dest)) mkdirSync(dest, { recursive: true });

const somVan = (bytes) => createHash('sha256').update(bytes).digest('hex');

if (opruimen) {
  const horenErbij = new Set([
    ...[...nodig].map((naam) => lock.packages[naam].file_name),
    ...vanPypi.map((p) => p.bestand),
  ]);
  // Een pakket is een wheel of een zip met een gedeelde bibliotheek
  // (libopenssl); van PyPI komt soms een los bestand uit de bron (sqlitedict).
  for (const bestand of readdirSync(dest).filter((n) => /\.(whl|zip|py|txt)$/.test(n))) {
    if (horenErbij.has(bestand)) continue;
    rmSync(join(dest, bestand));
    console.log(`weg: ${bestand}`);
  }
}

let opgehaald = 0;
for (const naam of [...nodig].sort()) {
  const pakket = lock.packages[naam];
  const doel = join(dest, pakket.file_name);
  if (existsSync(doel) && somVan(readFileSync(doel)) === pakket.sha256) continue;
  const antwoord = await fetch(basis + pakket.file_name);
  if (!antwoord.ok) {
    console.error(`\n${pakket.file_name}: HTTP ${antwoord.status}`);
    console.error('Lukt het niet? Deze wheels staan niet op PyPI, alleen in de');
    console.error('Pyodide-distributie. Draai dit vanaf een machine die de CDN kan');
    console.error('bereiken, of geef met --basis een mirror op.');
    process.exit(1);
  }
  const bytes = Buffer.from(await antwoord.arrayBuffer());
  const som = somVan(bytes);
  if (pakket.sha256 && som !== pakket.sha256) {
    console.error(`\n${pakket.file_name}: checksum klopt niet`);
    console.error(`  verwacht ${pakket.sha256}`);
    console.error(`  gekregen ${som}`);
    process.exit(1);
  }
  writeFileSync(doel, bytes);
  opgehaald++;
}

/** Haalt één bestand van een versie bij PyPI en legt het tegen zijn sha256. */
async function vanPypiHalen(naam, pakketVersie, bestand, sha256) {
  // PyPI zegt per versie waar elk bestand staat.
  const index = await fetch(`https://pypi.org/pypi/${naam}/${pakketVersie}/json`);
  if (!index.ok) {
    console.error(`\n${naam} ${pakketVersie}: PyPI geeft HTTP ${index.status}`);
    process.exit(1);
  }
  const gevonden = (await index.json()).urls.find((u) => u.filename === bestand);
  if (!gevonden) {
    console.error(`\n${naam} ${pakketVersie}: PyPI kent geen bestand ${bestand}`);
    process.exit(1);
  }
  const antwoord = await fetch(gevonden.url);
  if (!antwoord.ok) {
    console.error(`\n${bestand}: HTTP ${antwoord.status}`);
    process.exit(1);
  }
  const bytes = Buffer.from(await antwoord.arrayBuffer());
  if (somVan(bytes) !== sha256) {
    console.error(`\n${bestand}: checksum klopt niet met pyodide-pypi.json`);
    console.error(`  verwacht ${sha256}`);
    console.error(`  gekregen ${somVan(bytes)}`);
    process.exit(1);
  }
  return bytes;
}

/** Eén bestand uit een .tar.gz, of null als het er niet in zit. */
function uitTar(tarGz, lid) {
  const tar = gunzipSync(tarGz);
  for (let plek = 0; plek + 512 <= tar.length; ) {
    const kop = tar.subarray(plek, plek + 512);
    const tekst = (van, tot) => kop.subarray(van, tot).toString('utf8').replace(/\0.*$/s, '');
    const naam = tekst(0, 100);
    if (naam === '') break;
    const voor = tekst(345, 500);
    const grootte = Number.parseInt(tekst(124, 136).trim() || '0', 8);
    if ((voor ? `${voor}/${naam}` : naam) === lid) {
      return tar.subarray(plek + 512, plek + 512 + grootte);
    }
    plek += 512 + Math.ceil(grootte / 512) * 512;
  }
  return null;
}

const bronnen = new Map();
for (const p of vanPypi) {
  const doel = join(dest, p.bestand);
  if (existsSync(doel) && somVan(readFileSync(doel)) === p.sha256) continue;
  let bytes;
  if (p.bron) {
    if (!bronnen.has(p.bron.bestand)) {
      bronnen.set(
        p.bron.bestand,
        await vanPypiHalen(p.naam, p.versie, p.bron.bestand, p.bron.sha256),
      );
    }
    bytes = uitTar(bronnen.get(p.bron.bestand), p.bron.lid);
    if (!bytes) {
      console.error(`\n${p.bron.bestand}: geen bestand ${p.bron.lid}`);
      process.exit(1);
    }
    if (somVan(bytes) !== p.sha256) {
      console.error(`\n${p.bestand}: checksum klopt niet met pyodide-pypi.json`);
      process.exit(1);
    }
  } else {
    bytes = await vanPypiHalen(p.naam, p.versie, p.bestand, p.sha256);
  }
  writeFileSync(doel, bytes);
  opgehaald++;
}

console.log(
  `\n${opgehaald} bestanden opgehaald en op checksum gecontroleerd; de rest stond er al.`,
);
if (!opruimen) {
  console.log('Wheels van een vorige Pyodide-versie ruim je op met --opruimen.');
}
