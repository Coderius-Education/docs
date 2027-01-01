/**
 * De spelerpagina (/speler) speelt een project uit de Online Editor af: een
 * project 'Python met play' met main.py en eventueel andere .py-bestanden,
 * plaatjes en geluiden. De editor zet de pagina in een iframe en stuurt de
 * bestanden met postMessage; de pagina laat ze draaien in dezelfde
 * zandbak-iframe als de speeltuinen van play (engine.js, met de wheels en
 * Pyodide van deze site).
 *
 * Hier staan de regels zonder DOM, zodat ze in node te testen zijn
 * (protocol.test.ts). De pagina zelf staat in index.js.
 */

import { SITES_BY_ID } from '@coderius/shared/sites';

/** Elk bericht van en naar de editor draagt een `bron`, zodat geen van beide
 * een bericht van iets anders op de pagina voor het zijne houdt. */
export const VAN_EDITOR = 'coderius-editor';
export const VAN_SPELER = 'coderius-speler';

/**
 * Het vak van de speler bedekt de hele pagina, boven alles. Krijgt het iframe
 * van de editor op /play/speler een andere pagina van play (een server of
 * service worker die bij een onbekend adres de startpagina geeft), dan start
 * de speler daar ook, maar lag de navbar van play over het spel: in de editor
 * stond een website met een half spel erin.
 * @type {import('react').CSSProperties}
 */
export const VAK_STIJL = {
  position: 'fixed',
  inset: 0,
  zIndex: 2147483647,
  background: '#1a1a2e',
};

/** Waar de bestanden staan in Pyodide (zie zetProjectKlaar in engine.js). */
export const PROJECTMAP = '/home/pyodide/project';

/** Meer dan dit stuurt de pagina niet door: een project is een spel, geen archief. */
export const MAX_BESTANDEN = 200;
export const MAX_BYTES = 30 * 1024 * 1024;

const LOKAAL = new Set(['localhost', '127.0.0.1', '[::1]']);

// De IDE draait tot en met legacyLiveUntil ook nog op zijn oude subdomein
// (ide.coderius.nl), en zet de speler dan in een iframe op de host van play.
// Het vak komt, net als in spelerAdres.ts van de IDE, uit het adres van play:
// het adres dat de IDE opent en de host die hier vertrouwt, zijn dezelfde.
const OUDE_EDITOR = new URL(SITES_BY_ID.ide.legacyUrl ?? 'https://ide.invalid').hostname.split(
  '.',
)[0];
const VAK = new URL(SITES_BY_ID.play.url).hostname.split('.')[0];
const OUDE_EDITOR_TOT = SITES_BY_ID.ide.legacyLiveUntil ?? '';

/**
 * Of de IDE op zijn oude subdomein nog draait: tot en met legacyLiveUntil,
 * een datum in Nederland (in UTC liep hij er twee uur over). Het hangt af van
 * de klok van de computer: staat die maanden vooruit, dan start een spel op
 * ide.coderius.nl niet. Dat risico is genomen; anders bleef de speler het
 * subdomein vertrouwen als de IDE er al lang weg is.
 * @param {Date} [nu]
 */
export function oudeEditorLeeft(nu = new Date()) {
  const vandaag = nu.toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' });
  return OUDE_EDITOR_TOT !== '' && vandaag <= OUDE_EDITOR_TOT;
}

/**
 * Alleen een editor op dezelfde host mag de speler aansturen: de cursussen van
 * een vak staan onder één host (informatica.coderius.nl/ide/ en /play/). De
 * enige andere is de IDE op zijn oude subdomein: ide.<domein> naast
 * informatica.<domein>, met hetzelfde protocol en dezelfde poort, en alleen
 * zolang de IDE daar draait (`oudeEditorLeeft`). Bij
 * `pnpm start` draait elke site op een eigen poort van localhost; die mogen
 * elkaar ook.
 * @param {string} herkomst de origin van het bericht
 * @param {string} eigen de origin van de spelerpagina
 * @param {Date} [nu]
 */
export function isVertrouwd(herkomst, eigen, nu = new Date()) {
  if (typeof herkomst !== 'string' || typeof eigen !== 'string') return false;
  if (herkomst === eigen) return true;
  try {
    const a = new URL(herkomst);
    const b = new URL(eigen);
    if (a.protocol !== b.protocol) return false;
    if (LOKAAL.has(a.hostname) && LOKAAL.has(b.hostname)) return true;
    return (
      oudeEditorLeeft(nu) &&
      a.port === b.port &&
      b.hostname.startsWith(`${VAK}.`) &&
      a.hostname === `${OUDE_EDITOR}.${b.hostname.slice(VAK.length + 1)}`
    );
  } catch {
    return false;
  }
}

/** Een pad in het project: relatief, met mappen, zonder `..` of vreemde tekens. */
export function isGeldigPad(pad) {
  if (typeof pad !== 'string' || pad.length === 0 || pad.length > 200) return false;
  if (pad.startsWith('/') || pad.includes('\\') || pad.includes('\0')) return false;
  return pad.split('/').every((deel) => deel !== '' && deel !== '.' && deel !== '..');
}

/** De bytes van een data:-URL (een plaatje of geluid uit de editor), of null. */
export function bytesVanDataUrl(inhoud) {
  const m = /^data:[^,]*;base64,/.exec(inhoud);
  if (!m) return null;
  const binair = atob(inhoud.slice(m[0].length));
  const bytes = new Uint8Array(binair.length);
  for (let i = 0; i < binair.length; i++) bytes[i] = binair.charCodeAt(i);
  return bytes;
}

const IMPORT_PLAY = /^\s*(import\s+play\b|from\s+play\s+import\b)/m;
const IMPORT_PYGAME = /^\s*(import\s+pygame\b|from\s+pygame\b)/m;

/**
 * Wat de zandbak moet draaien: de code van het startbestand, met wat de
 * speeltuin van play er ook mee doet. Een programma met play dat
 * `play.start_program()` vergeet, krijgt hem erbij (zoals in de speeltuin);
 * een programma met alleen pygame krijgt een `await` in elke while-lus
 * (`ensureAsync`), anders bevriest de pagina. Dat laatste geldt alleen voor
 * het startbestand: een lus in een ander bestand blijft zoals hij is.
 *
 * Geeft `{ fout }` terug als het project niet te draaien is, anders de run.
 * @param {unknown} bestanden pad -> tekst of data:-URL
 * @param {unknown} entry het startbestand
 * @param {(code: string) => { code: string, lineOffset: number, ingevoegd: number[] }} ensureAsync
 * @returns {{ fout: string } | { code: string, mode: string, lineOffset: number, ingevoegd: number[], bestanden: Record<string, string | Uint8Array> }}
 */
export function maakRun(bestanden, entry, ensureAsync) {
  if (!bestanden || typeof bestanden !== 'object' || Array.isArray(bestanden)) {
    return { fout: 'Er kwamen geen bestanden mee.' };
  }
  const paden = Object.keys(bestanden);
  if (paden.length > MAX_BESTANDEN) {
    return {
      fout: `Je project heeft ${paden.length} bestanden; de speler neemt er hoogstens ${MAX_BESTANDEN}.`,
    };
  }
  if (typeof entry !== 'string' || !isGeldigPad(entry) || typeof bestanden[entry] !== 'string') {
    return { fout: 'Het startbestand staat niet in je project.' };
  }
  if (!entry.endsWith('.py')) return { fout: `Het startbestand ${entry} is geen .py-bestand.` };

  /** @type {Record<string, string | Uint8Array>} */
  const uit = {};
  let totaal = 0;
  for (const pad of paden) {
    const inhoud = bestanden[pad];
    if (!isGeldigPad(pad)) return { fout: `De bestandsnaam ${pad} kan niet.` };
    if (typeof inhoud !== 'string') return { fout: `${pad} is geen tekst en geen bestand.` };
    const bytes = bytesVanDataUrl(inhoud);
    totaal += bytes ? bytes.length : inhoud.length;
    uit[pad] = bytes ?? inhoud;
  }
  if (totaal > MAX_BYTES) {
    return { fout: 'Je project is groter dan 30 MB. Haal een paar grote bestanden weg.' };
  }

  const bron = bestanden[entry];
  if (IMPORT_PLAY.test(bron)) {
    const code = bron.includes('start_program') ? bron : `${bron}\nplay.start_program()`;
    return { code, mode: 'play', lineOffset: 0, ingevoegd: [], bestanden: uit };
  }
  if (IMPORT_PYGAME.test(bron)) {
    const { code, lineOffset, ingevoegd } = ensureAsync(bron);
    return { code, mode: 'pygame', lineOffset, ingevoegd, bestanden: uit };
  }
  return { code: bron, mode: 'play', lineOffset: 0, ingevoegd: [], bestanden: uit };
}

// biome-ignore lint/suspicious/noControlCharactersInRegex: de escape van een kleurcode
const KLEURCODE = /\x1b\[[0-9;]*m/g;

/**
 * Een melding zoals de leerling zijn bestanden kent: het startbestand heet in
 * de zandbak `<jouw_code>` en de andere staan onder de projectmap.
 *
 * Een programma met alleen pygame zet de zandbak in `async def main()` en roept
 * die onderaan aan (`ensureAsync`, mode `pygame`). Die aanroep staat voorbij
 * het eind van het bestand ("runner.py, line 149" in een bestand van 146
 * regels), en de code van de leerling heette daardoor `main`. Met `omhuld`
 * valt de aanroep weg en heet de regel eronder weer `<module>`.
 * @param {string} tekst
 * @param {string} entry
 * @param {boolean} [omhuld] de run is omhuld door ensureAsync
 */
export function netteMelding(tekst, entry, omhuld = false) {
  // De logger van play zet kleurcodes van een terminal om een fout; in de
  // uitvoer van de editor stonden ze als losse tekens ("[0m").
  const kaal = String(tekst).replace(KLEURCODE, '');
  const regels = (omhuld ? zonderOmhulling(kaal) : kaal)
    .split('File "<jouw_code>"')
    .join(`File "${entry}"`)
    .split(`${PROJECTMAP}/`)
    .join('')
    .split('\n');
  // De binnenkant van Pyodide (`File "/lib/python3…/_pyodide/…"`) staat
  // boven elke fout en zegt de leerling niets: die regels en de code eronder
  // vallen weg.
  const uit = [];
  let binnenkant = false;
  for (const regel of regels) {
    if (/^ {2}File "/.test(regel))
      binnenkant = /^ {2}File "\/lib\/python[^"]*\/_pyodide\//.test(regel);
    else if (!/^ {4}/.test(regel)) binnenkant = false;
    if (!binnenkant) uit.push(regel);
  }
  return uit.join('\n');
}

/**
 * Haalt de aanroep van de omhulling uit een traceback: in een omhulde run staat
 * alle code van het startbestand in `main`, dus een regel van `<jouw_code>` op
 * het hoofdniveau is die aanroep. De `main` direct eronder is het hoofdniveau
 * van de leerling; een eigen functie `main` verderop blijft `main`.
 * @param {string} tekst
 */
function zonderOmhulling(tekst) {
  const uit = [];
  let weg = false;
  let naAanroep = false;
  for (const regel of tekst.split('\n')) {
    if (/^ {2}File "/.test(regel)) {
      weg = /^ {2}File "<jouw_code>", line \d+, in <module>$/.test(regel);
      if (weg) {
        naAanroep = true;
        continue;
      }
      if (naAanroep && /^ {2}File "<jouw_code>", line \d+, in main$/.test(regel)) {
        uit.push(regel.replace(/, in main$/, ', in <module>'));
      } else uit.push(regel);
      naAanroep = false;
      continue;
    }
    if (weg && /^ {4}/.test(regel)) continue;
    weg = false;
    uit.push(regel);
  }
  return uit.join('\n');
}
