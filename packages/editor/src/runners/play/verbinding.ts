// De verbinding met de spelerpagina van play (/play/speler). Een project
// 'Python met play' draait niet in de Pyodide van de editor maar op die
// pagina: daar staan de wheels van play en pymunk, de zandbak-iframe waarin
// de code van de leerling niet bij de opslag van de cursussen kan, en het
// canvas voor pygame. De editor zet de pagina in een iframe (PlayRunner) en
// praat ermee met postMessage; het protocol staat aan de kant van play in
// sites/informatica/play/src/components/Speler/protocol.js.
//
// Hier de logica zonder DOM, zodat hij in node te testen is.

export const VAN_EDITOR = 'coderius-editor';
export const VAN_SPELER = 'coderius-speler';

let spelerAdres = '/play/speler';

/** Waar de speler staat. De IDE zet het uit de registry (runtime-paths.ts). */
export function setPlaySpelerUrl(adres: string): void {
  spelerAdres = adres;
}

export function playSpelerUrl(): string {
  return spelerAdres;
}

/**
 * Wat het vak van het spel toont. Het iframe laadt de spelerpagina, maar
 * laadt daar iets anders (een foutpagina, of een pagina van play die een
 * service worker nog bewaarde), dan stond die pagina in het vak: een website
 * in plaats van een spel. Het vak toont het iframe daarom pas als de speler
 * hallo zei, en zegt het als dat niet gebeurt.
 */
export type SpelerStatus = 'laden' | 'klaar' | 'mislukt';

export function spelerStatus(
  aanwezig: boolean,
  msSindsLaden: number,
  wachtMs: number,
): SpelerStatus {
  if (aanwezig) return 'klaar';
  return msSindsLaden >= wachtMs ? 'mislukt' : 'laden';
}

export type Gebeurtenis = { soort: 'uitvoer' | 'fout'; tekst: string } | { soort: 'einde' };

interface Run {
  id: string;
  melden(g: Gebeurtenis): void;
}

/**
 * Houdt bij of de speler er is (`hallo`) en welke run nu van ons is. Een
 * bericht van een eerdere run (de leerling startte opnieuw) gaat niet naar de
 * console van de nieuwe.
 */
export class Verbinding {
  private teller = 0;
  private run: Run | null = null;
  private wachtOpHallo: (() => void)[] = [];
  aanwezig = false;

  constructor(
    private readonly stuur: (bericht: Record<string, unknown>) => void,
    private readonly herkomst: () => string,
  ) {}

  /** Een nieuwe speler (het iframe laadde opnieuw): eerst weer hallo. */
  opnieuw(): void {
    this.aanwezig = false;
  }

  zegHallo(): void {
    this.stuur({ bron: VAN_EDITOR, type: 'hallo' });
  }

  /** Wacht tot de speler hallo zei, hoogstens `ms`. */
  wachtTotAanwezig(ms: number): Promise<boolean> {
    if (this.aanwezig) return Promise.resolve(true);
    return new Promise((klaar) => {
      const timer = setTimeout(() => klaar(false), ms);
      this.wachtOpHallo.push(() => {
        clearTimeout(timer);
        klaar(true);
      });
    });
  }

  /** Start een run; `melden` krijgt de uitvoer en het einde. */
  start(bestanden: Readonly<Record<string, string>>, entry: string, melden: Run['melden']): string {
    this.beeindig();
    this.teller += 1;
    const id = String(this.teller);
    this.run = { id, melden };
    this.stuur({ bron: VAN_EDITOR, type: 'run', id, bestanden, entry });
    return id;
  }

  /** Stop de run die nu loopt (de knop Stop, of een nieuwe run). */
  stop(): void {
    if (!this.run) return;
    this.stuur({ bron: VAN_EDITOR, type: 'stop', id: this.run.id });
    this.beeindig();
  }

  private beeindig(): void {
    const run = this.run;
    this.run = null;
    run?.melden({ soort: 'einde' });
  }

  /** Verwerkt een bericht van het iframe; `bron` is al gecontroleerd. */
  ontvang(origin: string, data: unknown): void {
    if (origin !== this.herkomst()) return;
    const d = data as {
      bron?: unknown;
      type?: unknown;
      id?: unknown;
      tekst?: unknown;
      einde?: unknown;
    };
    if (!d || d.bron !== VAN_SPELER || typeof d.type !== 'string') return;
    if (d.type === 'hallo') {
      this.aanwezig = true;
      for (const k of this.wachtOpHallo.splice(0)) k();
      return;
    }
    if (!this.run || d.id !== this.run.id) return;
    const tekst = typeof d.tekst === 'string' ? d.tekst : '';
    if (d.type === 'uitvoer') this.run.melden({ soort: 'uitvoer', tekst });
    else if (d.type === 'fout') {
      this.run.melden({ soort: 'fout', tekst });
      if (d.einde) this.beeindig();
    }
  }
}
