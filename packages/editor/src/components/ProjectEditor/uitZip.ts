import { unzipSync } from 'fflate';
import type { RunnerId } from '../../runners/types';
import {
  MAX_UPLOAD_BYTES,
  alsDataUrl,
  isAfbeelding,
  isTekstbestand,
  leesbareGrootte,
} from '../../vfs/bestanden';
import type { Project } from '../../vfs/types';
import { isValidPath } from './paths';
import { geimporteerdeNamen, losseScripts } from './verouderd';
import { ZIP_MERK } from './zip';

// Een project staat in de browser van één computer. Downloaden (.zip) haalde
// het eruit, maar terug kon het niet: op een andere computer maakte een
// leerling het project opnieuw en uploadde hij zijn bestanden één voor één.
// Hier wordt een zip weer een project.
//
// Een zip van de editor draagt in zijn commentaar mee wat voor project het is
// (zip.ts). Een andere zip (de map van een leerling, opnieuw ingepakt) niet:
// dan kijkt de editor naar de bestanden.

/** Een fout met een melding voor de leerling. */
export class ZipFout extends Error {
  override name = 'ZipFout';
}

export interface UitZip extends Pick<Project, 'runnerId' | 'entry' | 'files' | 'folders'> {
  naam: string;
  /** Bestanden die te groot zijn voor de editor, of een naam hebben die hij niet aankan. */
  overgeslagen: string[];
}

export const MAX_ZIP_BESTANDEN = 1000;
export const MAX_ZIP_BYTES = 100 * 1024 * 1024;

/** Wat een computer of een programma erbij zet, en niet van de leerling is. */
const ROMMEL = new Set([
  '__MACOSX',
  '.DS_Store',
  'Thumbs.db',
  'desktop.ini',
  '__pycache__',
  '.git',
  '.idea',
  '.vscode',
  'node_modules',
  'site-packages',
  '.venv',
  'venv',
]);

const isRommel = (pad: string) => pad.split('/').some((deel) => ROMMEL.has(deel));

interface Kenmerk {
  naam: string;
  runnerId: string;
  entry: string;
  tekst: string[];
}

/** Wat de editor bij het downloaden in het commentaar zette, of null. */
function leesKenmerk(zip: Uint8Array): Kenmerk | null {
  const staart = new TextDecoder('latin1').decode(zip.subarray(-65_535));
  const begin = staart.lastIndexOf(ZIP_MERK);
  if (begin === -1) return null;
  try {
    const d = JSON.parse(staart.slice(begin + ZIP_MERK.length));
    if (typeof d.naam !== 'string' || typeof d.runnerId !== 'string') return null;
    if (typeof d.entry !== 'string') return null;
    const tekst = Array.isArray(d.tekst) ? d.tekst : [];
    return { naam: d.naam, runnerId: d.runnerId, entry: d.entry, tekst };
  } catch {
    return null;
  }
}

/**
 * Een naam in een zip is UTF-8, maar Finder op een Mac zegt dat er niet bij, en
 * dan werd "café.png" onleesbaar.
 */
function leesNaam(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('latin1').decode(bytes);
  }
}

/**
 * Een Mac schrijft de é als twee tekens (NFD); de code van de leerling heeft er
 * één. Oude programma's op Windows zetten een \ tussen de mappen.
 */
const netPad = (naam: string) => naam.normalize('NFC').replace(/\\/g, '/');

/** De inhoud als tekst, of null als het geen tekst is. */
function alsTekst(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** De map die om alles heen zit ("mijn-spel/"), ook als het er twee zijn. */
function buitensteMap(paden: readonly string[]): string {
  let map = '';
  for (;;) {
    const rest = paden.map((p) => p.slice(map.length));
    const eerste = rest[0]?.split('/')[0];
    if (!eerste || !rest.every((p) => p.startsWith(`${eerste}/`))) return map;
    map += `${eerste}/`;
  }
}

const BORD = ['machine', 'micropython', 'leaphymicropython', 'rp2', 'neopixel'];

/** Wat voor project dit is en waar het begint, uit de bestanden zelf; null als niets draait. */
export function raadProject(
  files: Readonly<Record<string, string>>,
): { runnerId: RunnerId; entry: string } | null {
  const diepte = (pad: string) => pad.split('/').length;
  // Het minst diep eerst, daarna op naam.
  const opPlek = (paden: string[]) =>
    paden.sort((a, b) => diepte(a) - diepte(b) || a.localeCompare(b));
  const naamVan = (pad: string) => pad.split('/').pop() ?? pad;

  const py = opPlek(Object.keys(files).filter((p) => p.endsWith('.py')));
  if (py.length > 0) {
    const namen = new Map(py.map((p) => [p, geimporteerdeNamen(files[p])]));
    const met = (modules: string[]) => py.filter((p) => modules.some((m) => namen.get(p)?.has(m)));
    const soorten: [RunnerId, string[]][] = [
      ['fastapi', met(['fastapi'])],
      ['play', met(['play', 'pygame'])],
      ['micropython', met(BORD)],
    ];
    const [runnerId, herkend] = soorten.find(([, p]) => p.length > 0) ?? ['python', []];
    // Het startbestand heet meestal main.py. Anders is het een bestand dat
    // geen ander bestand importeert, het liefst een waaraan de soort te zien
    // is: runner.py bij Tic-Tac-Toe, niet tictactoe.py.
    const los = losseScripts(files, '');
    const keuzes = [
      py.filter((p) => naamVan(p) === 'main.py'),
      herkend.filter((p) => los.has(p)),
      py.filter((p) => los.has(p) && files[p].includes('__main__')),
      py.filter((p) => los.has(p)),
      py,
    ];
    return { runnerId, entry: keuzes.find((k) => k.length > 0)?.[0] ?? py[0] };
  }

  const html = opPlek(Object.keys(files).filter((p) => /\.html?$/i.test(p)));
  if (html.length === 0) return null;
  return { runnerId: 'web', entry: html.find((p) => naamVan(p) === 'index.html') ?? html[0] };
}

/** De naam van het project uit die van het bestand: "Mijn-spel (1).zip" is Mijn-spel. */
export function naamUitBestand(bestandsnaam: string): string {
  const kaal = bestandsnaam.replace(/\.zip$/i, '').replace(/\s*\(\d+\)$/, '');
  return kaal.trim() || 'Project';
}

function pakUit(zip: Uint8Array, eigen: boolean) {
  const mappen: string[] = [];
  const overgeslagen: string[] = [];
  // De naam in de zip -> het pad in het project.
  const namen = new Map<string, string>();
  let bytes = 0;
  let uitgepakt: Record<string, Uint8Array>;
  try {
    uitgepakt = unzipSync(zip, {
      filenameDecoder: leesNaam,
      filter: (f) => {
        const pad = netPad(f.name);
        if (!eigen && isRommel(pad)) return false;
        if (pad.endsWith('/')) {
          const map = pad.slice(0, -1);
          if (isValidPath(map)) mappen.push(map);
          return false;
        }
        if (!isValidPath(pad) || f.originalSize > MAX_UPLOAD_BYTES) {
          overgeslagen.push(pad);
          return false;
        }
        // Vóór het uitpakken: een kleine zip kan gigabytes worden.
        namen.set(f.name, pad);
        bytes += f.originalSize;
        if (namen.size > MAX_ZIP_BESTANDEN || bytes > MAX_ZIP_BYTES) {
          throw new ZipFout(
            `Deze zip is te groot: de editor opent hooguit ${MAX_ZIP_BESTANDEN} bestanden en ${leesbareGrootte(MAX_ZIP_BYTES)}. Zip alleen de bestanden van je project.`,
          );
        }
        return true;
      },
    });
  } catch (err) {
    if (err instanceof ZipFout) throw err;
    throw new ZipFout(
      'Dit bestand is geen zip die de editor kan openen. Misschien is het niet helemaal gedownload, of zit er een wachtwoord op.',
    );
  }
  const inhoud = [...namen].map(([naam, pad]): [string, Uint8Array] => [pad, uitgepakt[naam]]);
  return { inhoud, mappen, overgeslagen };
}

/**
 * Het project in een zip. `runners` zijn de soorten die deze editor kent. Gooit
 * een ZipFout met een melding als er geen project van te maken is.
 */
export function projectUitZip(
  zip: Uint8Array,
  bestandsnaam: string,
  runners: readonly RunnerId[],
  dieper = true,
): UitZip {
  const kenmerk = leesKenmerk(zip);
  const { inhoud, mappen, overgeslagen } = pakUit(zip, kenmerk !== null);

  // Een zip met alleen een zip erin: de leerling pakte hem nog een keer in.
  if (dieper && inhoud.length === 1 && /\.zip$/i.test(inhoud[0][0])) {
    const naam = inhoud[0][0].split('/').pop() ?? inhoud[0][0];
    return projectUitZip(inhoud[0][1], naam, runners, false);
  }

  // Bij een zip van de editor kloppen de paden al; een map om alles heen is
  // dan de eigen map van de leerling.
  const buiten = kenmerk ? '' : buitensteMap(inhoud.map(([pad]) => pad));
  const files = Object.fromEntries(
    inhoud.map(([vol, bytes]) => {
      const pad = vol.slice(buiten.length);
      if (isTekstbestand(pad)) return [pad, new TextDecoder().decode(bytes)];
      // Een plaatje (ook een svg) is een plaatje, tenzij het in de editor
      // getypt is. De rest (Dockerfile, .env) is tekst als het tekst is.
      const kanTekst = kenmerk ? kenmerk.tekst.includes(pad) : !isAfbeelding(pad);
      const tekst = kanTekst ? alsTekst(bytes) : null;
      return [pad, tekst ?? alsDataUrl(pad, bytes)];
    }),
  );
  const paden = Object.keys(files);
  const folders = mappen
    .filter((m) => m.startsWith(buiten) && m.length > buiten.length)
    .map((m) => m.slice(buiten.length))
    .filter((m) => !paden.some((p) => p.startsWith(`${m}/`)));

  const soort =
    kenmerk && Object.hasOwn(files, kenmerk.entry)
      ? { runnerId: kenmerk.runnerId, entry: kenmerk.entry }
      : raadProject(files);
  if (!soort) {
    throw new ZipFout(
      'In deze zip staat geen bestand dat de editor kan uitvoeren. Een project heeft een .py-bestand of een .html-bestand.',
    );
  }
  if (!runners.includes(soort.runnerId)) {
    throw new ZipFout('Dit soort project kan deze editor niet openen.');
  }
  return {
    naam: kenmerk?.naam.trim().slice(0, 120) || naamUitBestand(bestandsnaam),
    ...soort,
    files,
    folders,
    overgeslagen: overgeslagen.map((p) => (p.startsWith(buiten) ? p.slice(buiten.length) : p)),
  };
}
