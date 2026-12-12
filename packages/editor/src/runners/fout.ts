import { foutInProject, foutVoorMelding } from '@coderius/python-runner/PyodideProvider';
import type { Fout } from '@coderius/shared/components/FoutMelding';

// De melding boven de editor bij een fout (FoutMelding, zoals in de
// oefenvelden van python, play en web): de regel, het bestand, de fout zoals
// Python of de browser hem geeft, en links naar de uitleg van de cursus. Een
// runner geeft hem met ctx.meldFout; dit zijn de stukken die er een Fout van
// maken.

export type { Fout };

/** Fouten die geen fout van de leerling zijn: een programma dat zichzelf stopt, of Stop. */
const GEEN_FOUT = new Set(['SystemExit', 'KeyboardInterrupt']);

const SOORT = /^([A-Za-z_][\w.]*)(?::|$)/;

/**
 * Een Fout uit de regel van de fout en de plek. De melding toont één regel:
 * een fout over meer regels (een ValidationError van pydantic) staat heel in
 * de uitvoer.
 */
export function meldingVan(
  tekst: string,
  regel: number | null,
  bestand: string | null,
): Fout | null {
  const eerste = tekst.split('\n')[0].trim();
  if (!eerste) return null;
  const soort = SOORT.exec(eerste)?.[1] ?? null;
  if (soort && GEEN_FOUT.has(soort)) return null;
  return { tekst: eerste, soort, regel, bestand };
}

/**
 * De fout van een run in Pyodide (Python, FastAPI), of null. Alleen een fout
 * van Python zelf (een traceback), en niet een programma dat zichzelf stopt
 * (foutVoorMelding). De regel is die in het bestand waar het misging: een
 * bestand dat het startbestand importeert, of het startbestand zelf.
 */
export function foutVanRun(ruw: string, entry: string): Fout | null {
  if (!foutVoorMelding(ruw)) return null;
  const waar = foutInProject(ruw);
  if (!waar) return null;
  return meldingVan(waar.tekst, waar.regel, plekVan(waar.regel, waar.bestand, entry));
}

/**
 * Het bestand van de melding. Zonder regel noemt de melding geen bestand: de
 * uitvoer zegt dan alleen de fout, en "Fout in main.py" stuurde de leerling
 * naar een bestand waar de fout op geen regel staat (een antwoord dat niet
 * bij het model van FastAPI past, een fout in Starlette).
 */
export function plekVan(
  regel: number | null,
  bestand: string | null,
  entry: string,
): string | null {
  if (regel === null) return null;
  return bestand ?? entry;
}

const TRACEBACK = 'Traceback (most recent call last):';
// De logger van play zet achter de fout waar hij hem meldde:
// " (game_loop_wrapper.py:31)", een bestand van play zelf. De speeltuin van
// play haalt het weg (LOGSTAART in foutmelding.js).
const LOGSTAART = / \([\w.]+\.py:\d+\)$/;
const STAP = /^\s*File "([^"]+)", line (\d+)/;
// Kleurcodes van een terminal (de logger van play zet ze om een fout).
// biome-ignore lint/suspicious/noControlCharactersInRegex: de escape van een kleurcode
const KLEUR = /\x1b\[[0-9;]*m/g;

/**
 * De fout uit een traceback van Python: de eerste regel zonder inspringing na
 * de laatste `Traceback`, en de laatste stap in een bestand van het project
 * (daar ging het mis in de code van de leerling). Null zonder traceback, of
 * bij een programma dat zichzelf stopt.
 *
 * @param bestanden de bestanden van het project
 * @param naam hoe een bestand in de traceback heet als dat anders is dan in
 *   het project (MicroPython: het startbestand staat op het board als
 *   `main.py`, en code van de REPL heet `<stdin>`)
 */
export function foutUitTraceback(
  tekst: string,
  bestanden: readonly string[],
  naam: Readonly<Record<string, string>> = {},
): Fout | null {
  const regels = tekst.replace(KLEUR, '').split('\n');
  // De laatste regel die op de kop van een traceback eindigt: op een board
  // delen de uitvoer en de fout één stroom, en een print(…, end='') ervoor
  // staat dan op dezelfde regel.
  let laatste = -1;
  for (let i = regels.length - 1; i >= 0 && laatste < 0; i--) {
    if (regels[i].trimEnd().endsWith(TRACEBACK)) laatste = i;
  }
  if (laatste < 0) return null;
  let bestand: string | null = null;
  let regel: number | null = null;
  for (let i = laatste + 1; i < regels.length; i++) {
    const r = regels[i];
    const stap = STAP.exec(r);
    if (stap) {
      const pad = Object.prototype.hasOwnProperty.call(naam, stap[1]) ? naam[stap[1]] : stap[1];
      if (bestanden.includes(pad)) {
        bestand = pad;
        regel = Number(stap[2]);
      }
      continue;
    }
    if (!r.trim() || /^\s/.test(r)) continue;
    return meldingVan(r.replace(LOGSTAART, ''), regel, bestand);
  }
  return null;
}

/**
 * Leest uitvoer die in stukken binnenkomt (een spel, een board) en geeft een
 * Fout zodra een traceback compleet is: de regel van de fout en een regeleinde
 * erachter. Elke traceback één keer.
 */
export class TracebackLezer {
  private buffer = '';

  constructor(
    private readonly bestanden: () => readonly string[],
    private readonly naam: Readonly<Record<string, string>> = {},
  ) {}

  /** Nieuwe uitvoer; geeft de fouten die daarmee compleet werden. */
  lees(tekst: string): Fout[] {
    this.buffer += tekst.replace(/\r\n?/g, '\n');
    const uit: Fout[] = [];
    for (;;) {
      const begin = this.buffer.indexOf(TRACEBACK);
      if (begin < 0) {
        // Bewaar alleen het stuk waar het begin van een kop in kan staan: de
        // laatste, nog niet afgemaakte regel, en daarvan niet meer dan de
        // kop lang is. Een board dat zonder regeleinde print, liet de buffer
        // anders eindeloos groeien, en elk stuk zocht hem helemaal af.
        const rest = this.buffer.slice(this.buffer.lastIndexOf('\n') + 1);
        this.buffer = rest.slice(-(TRACEBACK.length - 1));
        return uit;
      }
      const regels = this.buffer.slice(begin).split('\n');
      let eind = -1;
      // Alleen een regel met een regeleinde erachter is af.
      for (let i = 1; i < regels.length - 1; i++) {
        const r = regels[i].replace(KLEUR, '');
        if (STAP.test(r) || !r.trim() || /^\s/.test(r)) continue;
        eind = i;
        break;
      }
      if (eind < 0) {
        this.buffer = this.buffer.slice(begin);
        return uit;
      }
      const stuk = regels.slice(0, eind + 1).join('\n');
      const fout = foutUitTraceback(stuk, this.bestanden(), this.naam);
      if (fout) uit.push(fout);
      this.buffer = this.buffer.slice(begin + stuk.length + 1);
    }
  }

  /** Een nieuwe run: wat er nog half stond, hoort bij de vorige. */
  leeg(): void {
    this.buffer = '';
  }
}
