import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isStukVanMain, voegIn } from './voegin';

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
  /**
   * Een stuk van main.py (een endpoint dat erbij komt of verandert), geen heel
   * bestand. Telt niet als stand, wel voor main.py van een script (voegin.ts).
   */
  stuk: boolean;
  /**
   * Hoe een stuk van een ander bestand dan main.py erin gaat, zoals de runner
   * van de groene blokken het doet (src/gelukt/draai.py): erbij onderaan,
   * bovenaan, of vervang een functie of regel.
   */
  soort?: 'erbij' | 'bovenaan' | 'vervang';
  /** Een stuk dat niet draait (niet-compileren): niet toe te passen, wel een wijziging. */
  nietDraaien?: boolean;
  /**
   * Een script waarvan het groene blok direct volgt: tussen het script en
   * `{/* draai: script.py *\/}` staat geen codeblok, behalve het hele bestand
   * na de les. CI draait dat blok tegen main.py van na de les.
   */
  direct?: boolean;
}

const zonderLegeRegels = (code: string) =>
  code
    .split('\n')
    .filter((r) => r.trim())
    .map((r) => r.trimEnd())
    .join('\n');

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
const STUK = /^\s*\{\/\*\s*(erbij|bovenaan|vervang):\s*([^*\s;]+)/;
/** Een blok dat bewust niet draait. */
const NIET_DRAAIEN = /\{\/\*\s*(?:niet-compileren|niet-draaien)\b/;
/** "Maak naast `main.py` een bestand `bezoeker.py`:", aan het eind van de alinea. */
const MAAK = /\bMaak\b(?:[^.`]|`[^`]*`)*`[\w/]+\.py`:\s*$/;

/**
 * De naam van het script uit de zin erboven: de eerste naam na Maak die niet
 * main.py is. "Maak `bekijk_db.py`, naast `test_db.py`:" maakt bekijk_db.py.
 */
function scriptUitZin(alinea: string): string | undefined {
  const zin = alinea.trim();
  if (!MAAK.test(zin)) return undefined;
  const na = zin.slice(zin.search(/\bMaak\b/));
  return [...na.matchAll(/`([\w/]+\.py)`/g)].map((m) => m[1]).find((n) => n !== 'main.py');
}
/** Regels tussen de naam en het codeblok die de naam niet wegnemen. */
/**
 * Een stuk in een bestand dat geen main.py is, zoals src/gelukt/draai.py het
 * doet: erbij onderaan, bovenaan, en vervang de functie met dezelfde eerste
 * regel of de regel die tot de eerste ( gelijk is. Past het stuk nergens, dan
 * null: draai.py stopt dan ook (projectenPerLes noemt het in `nietIngevoegd`).
 */
export function zetStukIn(
  oud: string,
  code: string,
  soort: 'erbij' | 'bovenaan' | 'vervang',
): string | null {
  if (soort === 'erbij') return `${oud}\n${code}`;
  if (soort === 'bovenaan') return `${code}${oud}`;
  const regels = oud.split('\n');
  const nieuw = code.replace(/\n+$/, '').split('\n');
  if (/^(@|def |async def )/.test(nieuw[0])) {
    const begin = regels.flatMap((r, i) => (r === nieuw[0] ? [i] : []));
    if (begin.length !== 1) return null;
    // De functie loopt tot de eerste regel op het hoogste niveau na zijn
    // def: een lus onder een hulpfunctie in een script ging eerst mee weg.
    let eind = begin[0];
    while (eind < regels.length && !/^(async\s+)?def\s/.test(regels[eind])) eind++;
    eind++;
    while (eind < regels.length && !/^[^\s)\]}]/.test(regels[eind])) eind++;
    while (eind > begin[0] + 1 && regels[eind - 1].trim() === '') eind--;
    return [...regels.slice(0, begin[0]), ...nieuw, ...regels.slice(eind)].join('\n');
  }
  if (nieuw.length !== 1 || !nieuw[0].includes('(')) return null;
  const voor = nieuw[0].slice(0, nieuw[0].indexOf('('));
  const plek = regels.flatMap((r, i) => (r.startsWith(`${voor}(`) ? [i] : []));
  if (plek.length !== 1) return null;
  regels[plek[0]] = nieuw[0];
  return regels.join('\n');
}

/** Volgt het groene blok van `pad` direct op het codeblok dat eindigt op regel `na`? */
function draaitDirect(regels: string[], na: number, pad: string): boolean {
  let stand = false;
  for (let k = na + 1; k < regels.length; k++) {
    const r = regels[k];
    if (/<details\b/.test(r)) stand = /Zo ziet je/.test(`${r} ${regels[k + 1] ?? ''}`);
    if (/<\/details>/.test(r)) stand = false;
    const draai = /\{\/\*\s*draai:\s*([^;*\s]+)/.exec(r);
    if (draai) return draai[1] === pad;
    const open = OPEN.exec(r);
    if (!open) continue;
    if (!stand) return false;
    // Sla het hele bestand na de les over.
    for (k++; k < regels.length; k++) {
      if (regels[k].startsWith(`${open[1]}${open[2]}`) && regels[k].trim() === open[2]) break;
    }
  }
  return false;
}

const TUSSEN = /^\s*(<\/?CodeUitleg>|\{\/\*.*\*\/\})\s*$/;

/** De bestanden die een les laat zien, in volgorde, met hun plek in de les. */
export function getoond(bron: string): Getoond[] {
  const regels = bron.split('\n');
  const uit: Getoond[] = [];
  let label: string | null = null;
  let stuk: string | null = null;
  let stukSoort: 'erbij' | 'bovenaan' | 'vervang' | null = null;
  let nietDraaien = false;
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
      const s = STUK.exec(r);
      if (s) {
        stukSoort = s[1] as 'erbij' | 'bovenaan' | 'vervang';
        stuk = s[2];
      }
      if (NIET_DRAAIEN.test(r)) nietDraaien = true;
      if (r.trim() === '') {
        if (alinea) alinea = `${alinea}\n`;
      } else if (!TUSSEN.test(r)) {
        label = null;
        stuk = null;
        stukSoort = null;
        nietDraaien = false;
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
    const heel = python && isHeleApp(tekst);
    const uitZin = python && !stuk ? scriptUitZin(alinea) : undefined;
    // Een blok met een pad én een marker als erbij is een stuk van dat bestand.
    const doel = label && !stuk ? label : null;
    let pad: string | null = null;
    let isStuk = false;
    if (doel === 'main.py' || (!doel && heel)) {
      pad = 'main.py';
      isStuk = !heel;
    } else if (doel) pad = doel;
    else if (uitZin) pad = uitZin;
    else if (python && (stuk === 'main.py' || (!stuk && (nietDraaien || isStukVanMain(tekst))))) {
      pad = 'main.py';
      isStuk = true;
    } else if (stuk) {
      pad = stuk;
      isStuk = true;
    }
    if (pad) {
      uit.push({
        pad,
        code: tekst,
        // Het hele bestand na de les telt altijd, ook onder de opdrachten:
        // daar staat hij in Veiligheid vaak, aan het eind van de pagina.
        hoofdtekst: (uitklap > 0 && stand) || (!buitenHoofd && uitklap === 0),
        stand: uitklap > 0 && stand,
        opdracht: inOpdracht && uitklap === 0,
        stuk: isStuk,
        ...(isStuk && nietDraaien ? { nietDraaien: true } : {}),
        ...(isStuk && stukSoort && pad !== 'main.py' ? { soort: stukSoort } : {}),
        ...(python && pad !== 'main.py' && draaitDirect(regels, j, pad) ? { direct: true } : {}),
      });
    }
    label = null;
    stuk = null;
    stukSoort = null;
    nietDraaien = false;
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
  /**
   * Stukken die nergens pasten (erbij op een bestand dat er niet is, vervang
   * zonder functie of regel). draai.py stopt daarop; lessen.test.ts eist dat
   * deze lijst leeg is.
   */
  nietIngevoegd: string[];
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
      const alles = getoond(bron);
      const hoofd = alles.filter((b) => b.hoofdtekst);
      const app = hoofd.filter((b) => b.stand && b.pad === 'main.py').at(-1)?.code;
      const veiligheid = id.startsWith('veiligheid/');
      // main.py zoals de leerling hem heeft op de plek van een script: de stand
      // van de les ervoor, met de stukken die de les tot dan toe in main.py liet
      // zetten (voegin.ts). Het blok na de les had soms al de reparatie die de
      // les pas na het script laat maken (escape in /zoek), of miste wat de les
      // na het script in woorden weghaalt (/sessies in Handleiding uitzetten).
      let mainHier = stand['main.py'];
      // Een stuk dat niet in te voegen was (een regel uit een functie, een blok
      // dat niet draait): dan weet alleen het blok na de les hoe main.py is.
      let onvolledig = false;
      let laatsteWijziging = -1;
      alles.forEach((b, plek) => {
        if (b.hoofdtekst && b.pad === 'main.py' && !b.stand) laatsteWijziging = plek;
      });
      const mainVoor = (plek: number) =>
        onvolledig && plek > laatsteWijziging ? (app ?? mainHier) : mainHier;
      const scripts: Script[] = [];
      const nietIngevoegd: string[] = [];
      alles.forEach((b, plek) => {
        const script = veiligheid && b.pad.endsWith('.py') && b.pad !== 'main.py';
        if (b.hoofdtekst && b.pad === 'main.py') {
          if (b.stand) return;
          if (!b.stuk) {
            mainHier = b.code;
            return;
          }
          const nieuw = mainHier && !b.nietDraaien ? voegIn(mainHier, b.code) : mainHier;
          if (nieuw === mainHier) onvolledig = true;
          mainHier = nieuw;
          return;
        }
        if (b.hoofdtekst && b.soort) {
          const vorige = stand[b.pad];
          const nieuw = vorige === undefined ? null : zetStukIn(vorige, b.code, b.soort);
          if (nieuw === null) nietIngevoegd.push(`${b.soort}: ${b.pad}`);
          else stand[b.pad] = nieuw;
          return;
        }
        if (b.soort) return;
        if (b.hoofdtekst) {
          const vorige = stand[b.pad];
          const heelDocument = (code: string) => /^\s*(<!DOCTYPE|<html)/i.test(code);
          // Een nieuwe versie die net zo begint, of het hele document waar eerst
          // een stuk stond (een for-lus uit berichten.html). Een stuk na het
          // hele document vervangt het niet.
          const vervangt =
            vorige === undefined ||
            eersteRegel(vorige) === eersteRegel(b.code) ||
            b.stand ||
            (heelDocument(b.code) && !heelDocument(vorige));
          if (!vervangt) return;
          stand[b.pad] = b.code;
        } else if (!b.opdracht) return;
        // Volgt het groene blok direct, dan is main.py van na de les wat CI
        // naast dat blok legt (pogingen.py: de limiet op /wijzig staat alleen
        // in woorden). Is de stand op plek gelijk aan die van na de les, dan
        // ook die: dezelfde regelnummers als in het tabblad main.py.
        let main = b.direct && app ? app : mainVoor(plek);
        if (app && main && zonderLegeRegels(main) === zonderLegeRegels(app)) main = app;
        if (script && main) {
          scripts.push({
            pad: b.pad,
            code: b.code,
            files: { ...stand, [b.pad]: b.code, 'main.py': main },
          });
        }
      });
      const main = app ?? mainHier;
      if (main) stand['main.py'] = main;
      uit.set(id, { na: { ...stand }, scripts, nietIngevoegd });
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
    /^(from fastapi import [^\n]*\bFastAPI\b|import fastapi\b)/m.test(code) &&
    // Een app met een endpoint. De bovenkant van main.py (de imports, app en
    // app.mount) is geen app: de link naar zo'n blok in CSS in een eigen
    // bestand gaf een 404 waar de les een blauwe kop belooft.
    /^@\w+\.(get|post|put|patch|delete|api_route|websocket)\(|\binclude_router\(/m.test(code)
  );
}

/** De titel van een les: de kop met één #, of de titel uit de front matter. */
export function titelVan(bron: string): string | null {
  const kop = /^#\s+(.+?)\s*(?:\\?\{#[^}]*\})?\s*$/m.exec(bron.replace(/^---[\s\S]*?---/, ''));
  if (kop) return kop[1].replace(/`/g, '');
  const fm = /^title:\s*['"]?(.+?)['"]?\s*$/m.exec(bron);
  return fm ? fm[1] : null;
}
