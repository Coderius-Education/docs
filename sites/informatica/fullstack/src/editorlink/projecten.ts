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

/** De bestanden die een les laat zien, in volgorde, met hun plek in de les. */
export function getoond(bron: string): Getoond[] {
  const regels = bron.split('\n');
  const uit: Getoond[] = [];
  let label: string | null = null;
  let buitenHoofd = false;
  let uitklap = 0;
  let stand = false;
  for (let i = 0; i < regels.length; i++) {
    const r = regels[i];
    if (/^##\s/.test(r)) buitenHoofd = /^##\s+(Er gaat iets mis|Opdracht)/.test(r);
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
      if (r.trim() !== '' && !/^\s*\{\/\*.*\*\/\}\s*$/.test(r)) label = null;
      continue;
    }
    const [, inspring, streepjes] = open;
    const code: string[] = [];
    let j = i + 1;
    for (; j < regels.length; j++) {
      if (regels[j].startsWith(`${inspring}${streepjes}`) && regels[j].trim() === streepjes) break;
      code.push(regels[j].startsWith(inspring) ? regels[j].slice(inspring.length) : regels[j]);
    }
    if (label) {
      uit.push({
        pad: label,
        code: `${code.join('\n')}\n`,
        hoofdtekst: !buitenHoofd && (uitklap === 0 || stand),
      });
    }
    label = null;
    i = j;
  }
  return uit;
}

const eersteRegel = (code: string) =>
  code
    .split('\n')
    .find((r) => r.trim() !== '')
    ?.trim() ?? '';

/**
 * Per les de bestanden naast main.py zoals ze na de hoofdtekst van die les
 * zijn. Een les die in geen reeks staat (de cheatsheet), heeft er geen.
 */
export function standenPerLes(
  docsDir: string,
  sidebars: Sidebars,
): Map<string, Record<string, string>> {
  const uit = new Map<string, Record<string, string>>();
  for (const reeks of reeksen(sidebars)) {
    const stand: Record<string, string> = {};
    for (const id of reeks) {
      let bron: string;
      try {
        bron = readFileSync(join(docsDir, `${id}.mdx`), 'utf8');
      } catch {
        try {
          bron = readFileSync(join(docsDir, `${id}.md`), 'utf8');
        } catch {
          continue;
        }
      }
      for (const b of getoond(bron)) {
        if (!b.hoofdtekst || b.pad === 'main.py') continue;
        const vorige = stand[b.pad];
        if (vorige !== undefined && eersteRegel(vorige) !== eersteRegel(b.code)) continue;
        stand[b.pad] = b.code;
      }
      uit.set(id, { ...stand });
    }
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
