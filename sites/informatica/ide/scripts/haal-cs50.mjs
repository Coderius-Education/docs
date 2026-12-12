// Haalt de bestanden van drie projecten van CS50 AI (Tic-Tac-Toe, PageRank,
// Shopping) naar static/cs50/ van de IDE, waar de startprojecten van de
// editor ze ophalen (src/cs50/templates.ts).
//
// Gebruik, vanuit sites/informatica/ide: pnpm haal:cs50 (achter een proxy met
// NODE_USE_ENV_PROXY=1 ervoor: de fetch van node leest HTTPS_PROXY anders niet).
//
// Elke zip wordt tegen een vaste sha256 gelegd (ZIPS hieronder): een nieuwe
// versie van CS50 is zo een bewuste wijziging. Het script schrijft per bestand
// de sha256 van het origineel en van wat in static/ staat naar
// src/cs50/bestanden.json; cs50.test.ts legt de bestanden daar weer tegen.
// pagerank.py en shopping.py krijgen één aanpassing (src/cs50/aanpassing.mjs):
// de editor geeft geen argument op de opdrachtregel mee.
//
// De bestanden van CS50 vallen onder CC BY-NC-SA 4.0; static/cs50/LEESMIJ.md
// noemt de bron. requirements.txt van Tic-Tac-Toe gaat niet mee: pygame staat
// al in de speler van play.

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { pasAan, wordtAangepast } from '../src/cs50/aanpassing.mjs';

const ZIPS = [
  {
    project: 'tictactoe',
    adres: 'https://cdn.cs50.net/ai/2023/x/projects/0/tictactoe.zip',
    sha256: '70b42d7a0ccc0ee49c43abdac72289d02c70f08eec5b46de245e7867501a2512',
    zonder: ['tictactoe/requirements.txt'],
  },
  {
    project: 'pagerank',
    adres: 'https://cdn.cs50.net/ai/2023/x/projects/2/pagerank.zip',
    sha256: '32ad071e368860b580db772606b38af402295630d2cd6b0269b069b1864077e8',
    zonder: [],
  },
  {
    project: 'shopping',
    adres: 'https://cdn.cs50.net/ai/2023/x/projects/4/shopping.zip',
    sha256: '0bb0953ac6361651711b8f4525e2918d4896206583e1b56de4d71a03a0150c26',
    zonder: [],
  },
];

const siteRoot = join(dirname(new URL(import.meta.url).pathname), '..');
const doel = join(siteRoot, 'static', 'cs50');

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

// De bestanden in een zip, via de centrale directory. Alleen wat CS50 gebruikt:
// opgeslagen (0) of deflate (8), geen zip64.
function pakUit(zip) {
  const eind = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eind < 0) throw new Error('geen zip');
  const aantal = zip.readUInt16LE(eind + 10);
  let plek = zip.readUInt32LE(eind + 16);
  const leden = [];
  for (let i = 0; i < aantal; i++) {
    const methode = zip.readUInt16LE(plek + 10);
    const grootte = zip.readUInt32LE(plek + 20);
    const naamLengte = zip.readUInt16LE(plek + 28);
    const extraLengte = zip.readUInt16LE(plek + 30);
    const commentaarLengte = zip.readUInt16LE(plek + 32);
    const lokaal = zip.readUInt32LE(plek + 42);
    const naam = zip.subarray(plek + 46, plek + 46 + naamLengte).toString('utf8');
    plek += 46 + naamLengte + extraLengte + commentaarLengte;
    if (naam.endsWith('/')) continue;
    const begin = lokaal + 30 + zip.readUInt16LE(lokaal + 26) + zip.readUInt16LE(lokaal + 28);
    const ruw = zip.subarray(begin, begin + grootte);
    if (methode !== 0 && methode !== 8) throw new Error(`${naam}: methode ${methode}`);
    leden.push({ naam, bytes: methode === 0 ? Buffer.from(ruw) : inflateRawSync(ruw) });
  }
  return leden;
}

const lijst = [];
for (const { project, adres, sha256: verwacht, zonder } of ZIPS) {
  const antwoord = await fetch(adres);
  if (!antwoord.ok) throw new Error(`${adres}: ${antwoord.status}`);
  const zip = Buffer.from(await antwoord.arrayBuffer());
  if (sha256(zip) !== verwacht) {
    throw new Error(`${adres} heeft een andere inhoud dan verwacht (sha256 ${sha256(zip)})`);
  }
  for (const { naam, bytes } of pakUit(zip).sort((a, b) => a.naam.localeCompare(b.naam))) {
    if (zonder.includes(naam)) continue;
    if (!naam.startsWith(`${project}/`)) throw new Error(`${naam} staat niet in ${project}/`);
    const uit = wordtAangepast(naam) ? Buffer.from(pasAan(naam, bytes.toString('utf8'))) : bytes;
    const pad = join(doel, naam);
    mkdirSync(dirname(pad), { recursive: true });
    writeFileSync(pad, uit);
    lijst.push({
      pad: naam,
      sha256: sha256(uit),
      ...(wordtAangepast(naam) ? { aangepast: true } : {}),
      bron: { zip: adres, sha256: sha256(bytes) },
    });
    console.log(`${naam}${wordtAangepast(naam) ? ' (aangepast)' : ''}`);
  }
}

writeFileSync(
  join(siteRoot, 'src', 'cs50', 'bestanden.json'),
  `${JSON.stringify(lijst, null, 2)}\n`,
);
console.log(`${lijst.length} bestanden in static/cs50/, en src/cs50/bestanden.json`);
