import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Welke bestanden een voorbeeld nodig heeft om in de Online Editor te starten.
// Een hele FastAPI-app in een les (een blok met FastAPI(…)) gebruikt vaak een
// template of een pagina uit static/ die een eerdere les liet maken. De link
// "Open in de editor" neemt die mee, zoals ze op dat moment in de route staan:
// de route is één project dat groeit (de FastAPI-route en Online zetten), of
// een reeks die opnieuw begint (elke categorie van Veiligheid).
//
// Een bestand telt als een les het in de hoofdtekst laat zien, met zijn pad
// erboven (<Bestand pad="…" /> of {/* bestand: … */}). Niet: wat onder Er gaat
// iets mis of een opdracht staat (een kapotte versie, een antwoord), en niet
// een uitklapblok, behalve "Zo ziet je … er nu uit". Een stuk van een bestand
// (een for-lus uit berichten.html) vervangt het hele bestand niet: een nieuwe
// versie begint zoals de vorige begon. main.py komt uit het blok zelf.

type Item = string | { type: string; label?: string; items: Item[] };
export type Sidebars = Record<string, Item[]>;

/** Een bestand dat een les laat zien. */
export interface Getoond {
  pad: string;
  code: string;
  hoofdtekst: boolean;
  /** In het uitklapblok "Zo ziet je … er nu uit": het hele bestand na de les. */
  stand: boolean;
  /** In een opdracht, niet in een uitklapblok (een tip of antwoord). */
  opdracht: boolean;
}

const plat = (items: Item[]): string[] =>
  items.flatMap((i) => (typeof i === 'string' ? [i] : plat(i.items)));

/**
 * De reeksen: lessen die samen één project zijn, in de volgorde van de route.
 * Een losse pagina in Veiligheid (de startpagina, het gereedschap) is een
 * eigen reeks.
 */
export function reeksen(sidebars: Sidebars): string[][] {
  const uit: string[][] = [];
  for (const [naam, items] of Object.entries(sidebars)) {
    if (naam === 'veiligheidSidebar') {
      for (const item of items) uit.push(typeof item === 'string' ? [item] : plat(item.items));
    } else if (naam !== 'unpluggedSidebar') {
      uit.push(plat(items));
    }
  }
  return uit;
}

const LABEL = /<Bestand\s+pad="([^"]+)"\s*\/>|\{\/\*\s*bestand:\s*([^*]+?)\s*\*\/\}/;
const OPEN = /^([ \t]*)(`{3,})(\w*)/;
/** Een marker van src/gelukt die een stuk in een bestaand bestand zet: geen heel bestand. */
const STUK = /^\s*\{\/\*\s*(erbij|bovenaan|vervang):/;
/** "Maak naast `main.py` een bestand `bezoeker.py`:": de naam van het script eronder. */
const MAAK = /\bMaak\b(?:[^.`]|`[^`]*`)*`([\w/]+\.py)`:\s*$/;
/** Regels tussen de naam en het codeblok die de naam niet wegnemen. */
const TUSSEN = /^\s*(<\/?CodeUitleg>|\{\/\*.*\*\/\})\s*$/;

/** De bestanden die een les laat zien, in volgorde, met hun plek in de les. */
export function getoond(bron: string): Getoond[] {
  const regels = bron.split('\n');
  const uit: Getoond[] = [];
  let label: string | null = null;
  let stuk = false;
  let alinea = '';
  let buitenHoofd = false;
  let inOpdracht = false;
  let uitklap = 0;
  let stand = false;
  for (let i = 0; i < regels.length; i++) {
    const r = regels[i];
    if (/^##\s/.test(r)) {
      buitenHoofd = /^##\s+(Er gaat iets mis|Opdracht)/.test(r);
      inOpdracht = /^##\s+Opdracht/.test(r);
    }
    if (/<details\b/.test(r)) {
      uitklap++;
      // De summary staat op dezelfde regel of de regel erna.
      stand = /Zo ziet je/.test(`${r} ${regels[i + 1] ?? ''}`);
    }
    if (/<\/details>/.test(r)) {
      uitklap = Math.max(0, uitklap - 1);
      if (uitklap === 0) stand = false;
    }
    const l = LABEL.exec(r);
    if (l) {
      label = (l[1] ?? l[2]).trim();
      continue;
    }
    const open = OPEN.exec(r);
    if (!open) {
      if (STUK.test(r)) stuk = true;
      if (r.trim() === '') {
        if (alinea) alinea = `${alinea}\n`;
      } else if (!TUSSEN.test(r)) {
        label = null;
        stuk = false;
        // Een nieuwe alinea na een lege regel; anders loopt de zin door.
        alinea = alinea.endsWith('\n') || !alinea ? r.trim() : `${alinea} ${r.trim()}`;
      }
      continue;
    }
    const [, inspring, streepjes, taal] = open;
    const code: string[] = [];
    let j = i + 1;
    for (; j < regels.length; j++) {
      if (regels[j].startsWith(`${inspring}${streepjes}`) && regels[j].trim() === streepjes) break;
      code.push(regels[j].startsWith(inspring) ? regels[j].slice(inspring.length) : regels[j]);
    }
    const tekst = `${code.join('\n')}\n`;
    const python = taal === 'python';
    const uitZin = python && !stuk ? MAAK.exec(alinea.trim())?.[1] : undefined;
    const pad =
      label ??
      (python && isHeleApp(tekst) ? 'main.py' : null) ??
      (uitZin && uitZin !== 'main.py' ? uitZin : null);
    if (pad) {
      uit.push({
        pad,
        code: tekst,
        // Het hele bestand na de les telt altijd, ook onder de opdrachten:
        // daar staat hij in Veiligheid vaak, aan het eind van de pagina.
        hoofdtekst: (uitklap > 0 && stand) || (!buitenHoofd && uitklap === 0),
        stand: uitklap > 0 && stand,
        opdracht: inOpdracht && uitklap === 0,
      });
    }
    label = null;
    stuk = false;
    alinea = '';
    i = j;
  }
  return uit;
}

const eersteRegel = (code: string) =>
  code
    .split('\n')
    .find((r) => r.trim() !== '')
    ?.trim() ?? '';

/** Een script naast de app in Veiligheid, met het project zoals het dan is. */
export interface Script {
  pad: string;
  code: string;
  files: Record<string, string>;
}

export interface LesProject {
  /** De bestanden na de hoofdtekst van de les, main.py meegeteld. */
  na: Record<string, string>;
  /** De scripts van de les (Veiligheid), elk met het project om hem te draaien. */
  scripts: Script[];
}

function leesLes(docsDir: string, id: string): string | null {
  for (const ext of ['mdx', 'md']) {
    try {
      return readFileSync(join(docsDir, `${id}.${ext}`), 'utf8');
    } catch {}
  }
  return null;
}

/**
 * Per les de bestanden zoals ze na de hoofdtekst van die les zijn, en de
 * scripts van die les. Een script (bezoeker.py) draait naast de app: zijn
 * project is main.py zoals de les hem laat staan (het uitklapblok "Zo ziet
 * je main.py er nu uit", ook als dat onder het script staat; src/gelukt doet
 * hetzelfde), met de bestanden en scripts van eerder in de reeks. Een les die
 * in geen reeks staat (de cheatsheet), heeft er geen.
 */
export function projectenPerLes(docsDir: string, sidebars: Sidebars): Map<string, LesProject> {
  const uit = new Map<string, LesProject>();
  for (const reeks of reeksen(sidebars)) {
    const stand: Record<string, string> = {};
    for (const id of reeks) {
      const bron = leesLes(docsDir, id);
      if (bron === null) continue;
      const hoofd = getoond(bron).filter((b) => b.hoofdtekst);
      const app = hoofd.filter((b) => b.stand && b.pad === 'main.py').at(-1)?.code;
      const scripts: Script[] = [];
      for (const b of hoofd) {
        if (b.pad === 'main.py') {
          stand['main.py'] = b.code;
          continue;
        }
        const vorige = stand[b.pad];
        if (vorige !== undefined && eersteRegel(vorige) !== eersteRegel(b.code)) continue;
        stand[b.pad] = b.code;
        const main = app ?? stand['main.py'];
        if (id.startsWith('veiligheid/') && b.pad.endsWith('.py') && main) {
          scripts.push({ pad: b.pad, code: b.code, files: { ...stand, 'main.py': main } });
        }
      }
      // Een script met een naam in een opdracht (dief.py) draait ook naast de
      // app; het komt niet in de stand, want de opdracht is niet verplicht.
      for (const b of getoond(bron)) {
        const main = app ?? stand['main.py'];
        if (!b.opdracht || !b.pad.endsWith('.py') || b.pad === 'main.py' || !main) continue;
        if (!id.startsWith('veiligheid/')) continue;
        scripts.push({
          pad: b.pad,
          code: b.code,
          files: { ...stand, 'main.py': main, [b.pad]: b.code },
        });
      }
      uit.set(id, { na: { ...stand }, scripts });
    }
  }
  return uit;
}

/** Per les de bestanden naast main.py zoals ze na de hoofdtekst van die les zijn. */
export function standenPerLes(
  docsDir: string,
  sidebars: Sidebars,
): Map<string, Record<string, string>> {
  const uit = new Map<string, Record<string, string>>();
  for (const [id, { na }] of projectenPerLes(docsDir, sidebars)) {
    const { 'main.py': _, ...rest } = na;
    uit.set(id, rest);
  }
  return uit;
}

/**
 * Of een python-blok een hele FastAPI-app is: met de import en de app. Een
 * losse regel `app = FastAPI(docs_url=None)` laat zien wat er verandert, en
 * gaf in de editor een NameError.
 */
export function isHeleApp(code: string): boolean {
  return (
    /^\w+\s*=\s*FastAPI\(/m.test(code) &&
    /^(from fastapi import [^\n]*\bFastAPI\b|import fastapi\b)/m.test(code)
  );
}

/** De titel van een les: de kop met één #, of de titel uit de front matter. */
export function titelVan(bron: string): string | null {
  const kop = /^#\s+(.+?)\s*(?:\\?\{#[^}]*\})?\s*$/m.exec(bron.replace(/^---[\s\S]*?---/, ''));
  if (kop) return kop[1].replace(/`/g, '');
  const fm = /^title:\s*['"]?(.+?)['"]?\s*$/m.exec(bron);
  return fm ? fm[1] : null;
}
