import { type Kast, idbKast } from '../oefenveld/opslag';
import { storageKey } from '../opslag';

// Mijn programma's: een speeltuin (de Python-Playground, de speeltuin van
// play) bewaart zijn code vanzelf (oefenveld/useOpslag), maar dat is één
// programma. Wie iets nieuws wil proberen zonder het vorige kwijt te raken,
// bewaart het onder een naam en opent het later weer (issue 269). Net als de
// oefenvelden in de IndexedDB van deze browser, per cursus een eigen database.

/** Wat een speeltuin bewaart: bij Python de code, bij play ook de bibliotheek. */
export type Werk = Record<string, string>;

export interface Programma<W extends Werk> {
  id: string;
  naam: string;
  werk: W;
  bewaardOp: number;
}

export interface Programmas<W extends Werk> {
  /** Het laatst bewaarde eerst. */
  lijst(): Promise<Programma<W>[]>;
  /** Onder dezelfde naam (hoofdletters tellen niet) komt het nieuwe ervoor in de plaats. */
  bewaar(naam: string, werk: W, nu?: number): Promise<Programma<W>>;
  verwijder(id: string): Promise<void>;
}

export const MAX_NAAM = 60;
const SLEUTEL = 'lijst';
const VERSIE = 1;

/** Een naam zoals hij in de lijst komt: zonder witruimte eromheen, niet te lang. */
export function schoneNaam(naam: string): string {
  return naam.replace(/\s+/g, ' ').trim().slice(0, MAX_NAAM);
}

interface Opties<W extends Werk> {
  /** Het registry-id van de site. */
  site: string;
  /** De naam van de database binnen de site, bv. 'speeltuin-programmas'. */
  naam: string;
  /** De delen van het werk; een programma zonder een van die delen telt niet. */
  delen: readonly (keyof W & string)[];
  kast?: Kast;
}

export function maakProgrammas<W extends Werk>(opties: Opties<W>): Programmas<W> {
  let kast = opties.kast;
  const deKast = () => {
    kast ??= idbKast(storageKey(opties.site, opties.naam), 'programmas');
    return kast;
  };
  const isProgramma = (p: unknown): p is Programma<W> => {
    if (!p || typeof p !== 'object') return false;
    const q = p as Partial<Programma<W>>;
    return (
      typeof q.id === 'string' &&
      typeof q.naam === 'string' &&
      typeof q.bewaardOp === 'number' &&
      !!q.werk &&
      opties.delen.every((d) => typeof (q.werk as W)[d] === 'string')
    );
  };
  const lees = async (): Promise<Programma<W>[]> => {
    const waarde = (await deKast().get(SLEUTEL)) as
      | { versie?: unknown; lijst?: unknown }
      | undefined;
    if (!waarde || waarde.versie !== VERSIE || !Array.isArray(waarde.lijst)) return [];
    return waarde.lijst.filter(isProgramma);
  };
  const schrijf = (lijst: Programma<W>[]) => deKast().set(SLEUTEL, { versie: VERSIE, lijst });
  const alleenDelen = (werk: W): W =>
    Object.fromEntries(opties.delen.map((d) => [d, werk[d]])) as unknown as W;

  return {
    async lijst() {
      return (await lees()).sort((a, b) => b.bewaardOp - a.bewaardOp);
    },
    async bewaar(naam, werk, nu = Date.now()) {
      const schoon = schoneNaam(naam);
      if (!schoon) throw new Error('Een programma heeft een naam nodig.');
      const lijst = await lees();
      const oud = lijst.find((p) => p.naam.toLowerCase() === schoon.toLowerCase());
      const programma: Programma<W> = {
        id: oud?.id ?? `${nu.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        naam: schoon,
        werk: alleenDelen(werk),
        bewaardOp: nu,
      };
      await schrijf([...lijst.filter((p) => p !== oud), programma]);
      return programma;
    },
    async verwijder(id) {
      const lijst = await lees();
      await schrijf(lijst.filter((p) => p.id !== id));
    },
  };
}

// ---- een .py-bestand ----

/** Hoe groot een .py-bestand mag zijn om te openen: een programma, geen dataset. */
export const MAX_BESTAND = 200 * 1024;

/** De bestandsnaam bij een programma: `Mijn spel` wordt `mijn_spel.py`. */
export function bestandsnaam(naam: string, extensie = '.py'): string {
  const basis = schoneNaam(naam)
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${basis || 'programma'}${extensie}`;
}

/** De naam van een programma uit een bestandsnaam: `vogel_spel.py` wordt `vogel_spel`. */
export function naamVanBestand(bestand: string): string {
  return schoneNaam(bestand.replace(/^.*[\\/]/, '').replace(/\.pyw?$/i, '')) || 'programma';
}

export type Gelezen = { naam: string; code: string } | { fout: string };

/** Een gekozen bestand als code, of de reden waarom niet. */
export async function leesBestand(bestand: {
  name: string;
  size: number;
  text(): Promise<string>;
}): Promise<Gelezen> {
  if (!/\.(py|pyw|txt)$/i.test(bestand.name)) {
    return { fout: `${bestand.name} is geen .py-bestand.` };
  }
  if (bestand.size > MAX_BESTAND) {
    return { fout: `${bestand.name} is groter dan 200 kB. Een programma is meestal veel kleiner.` };
  }
  const code = await bestand.text();
  if (code.includes('\0')) return { fout: `${bestand.name} is geen tekstbestand.` };
  return { naam: naamVanBestand(bestand.name), code: code.replace(/\r\n?/g, '\n') };
}

/**
 * De tekst van een gekozen bestand. `File.text()` kent niet elke browser uit
 * .browserslistrc (Safari vóór 14), FileReader wel.
 */
export function tekstVan(bestand: Blob): Promise<string> {
  if (typeof bestand.text === 'function') return bestand.text();
  return new Promise((ok, nee) => {
    const lezer = new FileReader();
    lezer.onload = () => ok(String(lezer.result));
    lezer.onerror = () => nee(lezer.error);
    lezer.readAsText(bestand);
  });
}

/** Laat de browser de code als bestand bewaren (in de map Downloads). */
export function downloadCode(naam: string, code: string): void {
  const blob = new Blob([code], { type: 'text/x-python;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = bestandsnaam(naam);
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Firefox en Safari halen de download soms pas na de klik op.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
