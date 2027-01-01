import { zonderCommentaar } from './commentaar';
import { maakOverzicht } from './overzicht';
import { MAX_PLEKKEN, plekkenIn, regelBegins } from './plekken';
import type {
  CheckReport,
  CheckerConfig,
  Concept,
  ConceptMatch,
  Plek,
  ProjectFiles,
} from './types';

// Analyseert een geüpload project tegen de conceptenlijst van een site. Puur
// een functie over ProjectFiles + config; geen DOM of netwerk. Regex-concepten
// tellen hun voorkomens in de tekstbestanden; pad-concepten checken of er een
// bestand met een matchend pad bestaat (mappenstructuur); handmatige concepten
// blijven hier onaangeroerd, want die stelt een mens vast — de docentweergave
// maakt er een vinkvakje van.

function withoutGlobal(re: RegExp): RegExp {
  return re.global ? new RegExp(re.source, re.flags.replace('g', '')) : re;
}

// matchAll gooit bij een patroon zonder g-vlag. validateCheckerConfig meldt
// zo'n patroon al; hier crasht de nakijker er in elk geval niet op.
function withGlobal(re: RegExp): RegExp {
  return re.global ? re : new RegExp(re.source, `${re.flags}g`);
}

export interface AnalyzeOpties {
  /**
   * Zoek ook wat buiten de lesstof valt (standaard aan). Alleen de
   * docentweergave toont dat; de leerlingweergave zet het uit, zodat een
   * leerling niet wacht op een scan waar hij niets van ziet.
   */
  buitenLesstof?: boolean;
  /**
   * Onthoud waar elk concept staat (standaard aan). Alleen de docent kan de
   * code openen; de leerlingweergave zet het uit en telt alleen.
   */
  plekken?: boolean;
  /**
   * Zoek de concepten (standaard aan). De leerlingweergave toont alleen het
   * bestandsoverzicht en zet dit uit: de afgeleide teksten en alle patronen
   * kostten bij een groot project ruim een seconde, waarin het scherm
   * vastzat, voor een uitkomst die niemand zag.
   */
  concepten?: boolean;
  /** Losse bestanden, zonder map of zip; zie ReadFilesResult. */
  losseBestanden?: boolean;
}

/**
 * Bestanden van een bibliotheek, samengenomen per map onder addons/, lib/,
 * vendor/ of node_modules/ (`addons/dialogue (45 bestanden)`). Een los
 * bestand (`static/js/htmx.min.js`) blijft zoals het is. Vier of meer
 * bestanden in dezelfde bovenste map zijn ook één regel: wie alleen de map
 * lib/ van het bord uploadt, krijgt `leaphymicropython/…` zonder lib/ ervoor
 * (de gemeenschappelijke map valt weg), en de melding noemde eerst alle 23.
 */
export function bibliotheekMappen(paden: string[]): string[] {
  const mapVan = (p: string) =>
    /^(.*?(?:^|\/)(?:addons|lib|vendor|node_modules)\/[^/]+)\//.exec(p)?.[1];
  const bovenste = new Map<string, number>();
  for (const p of paden) {
    const top = /^([^/]+)\//.exec(p)?.[1];
    if (top && !mapVan(p)) bovenste.set(top, (bovenste.get(top) ?? 0) + 1);
  }
  const perMap = new Map<string, string[]>();
  for (const p of paden) {
    const top = /^([^/]+)\//.exec(p)?.[1];
    const map = mapVan(p) ?? (top && (bovenste.get(top) ?? 0) >= 4 ? top : p);
    perMap.set(map, [...(perMap.get(map) ?? []), p]);
  }
  return [...perMap]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([map, lijst]) => (lijst.length > 1 ? `${map} (${lijst.length} bestanden)` : lijst[0]));
}

export function analyze(
  files: ProjectFiles,
  config: CheckerConfig,
  opties: AnalyzeOpties = {},
): CheckReport {
  const values = Object.values(files);
  const metPlekken = opties.plekken ?? true;
  const metConcepten = opties.concepten ?? true;

  const byKind: Record<string, number> = {};
  for (const k of config.fileKinds) byKind[k.id] = 0;
  let skippedTooLarge = 0;
  for (const f of values) {
    byKind[f.kind] = (byKind[f.kind] ?? 0) + 1;
    if (f.tooLarge) skippedTooLarge++;
  }

  // Groepeer de bestanden per kind, zodat een regex-concept alleen de
  // relevante bestandssoorten scant.
  const textByKind: Record<string, { path: string; content: string }[]> = {};
  // Dezelfde bestanden met commentaar, voor een concept met `metCommentaar`.
  const ruwByKind: Record<string, { path: string; content: string }[]> = {};
  const bibliotheken: string[] = [];
  let tekstbestanden = 0;
  for (const f of values) {
    if (f.content === null || !config.textKinds.includes(f.kind)) continue;
    tekstbestanden++;
    if (config.bibliotheek?.(f.path, f.content)) {
      bibliotheken.push(f.path);
      continue;
    }
    const taal = metConcepten ? config.commentaar?.[f.kind] : undefined;
    textByKind[f.kind] ??= [];
    textByKind[f.kind].push({
      path: f.path,
      content: taal ? zonderCommentaar(f.content, taal) : f.content,
    });
    ruwByKind[f.kind] ??= [];
    ruwByKind[f.kind].push({ path: f.path, content: f.content });
  }
  for (const a of metConcepten ? (config.afgeleid ?? []) : []) {
    const bucket: { path: string; content: string }[] = [];
    const alle = a.van.flatMap((van) => (textByKind[van] ?? []).map((f) => f.content));
    for (const van of a.van) {
      for (const f of textByKind[van] ?? []) {
        const content = a.maak(f.content, van, alle);
        // Een andere lengte zou de regelnummers laten verschuiven; dan liever
        // niets dan een plek in de verkeerde regel.
        if (content.length === f.content.length) bucket.push({ path: f.path, content });
      }
    }
    textByKind[a.kind] = bucket;
  }
  const allPaths = values.map((f) => f.path).sort((a, b) => a.localeCompare(b));
  // Alleen een tekstbestand kan als code open; een foto of geluid niet.
  const leesbaar = new Set(
    values
      .filter((f) => f.content !== null && config.textKinds.includes(f.kind))
      .map((f) => f.path),
  );
  // Regelstarts één keer per bestand, en alleen als er iets te vinden is.
  const begins = new Map<string, number[]>();
  const beginsVan = (path: string, content: string) => {
    let b = begins.get(path);
    if (!b) {
      b = regelBegins(content);
      begins.set(path, b);
    }
    return b;
  };

  const eigen = new Set(bibliotheken);
  const eigenBestanden: ProjectFiles = Object.fromEntries(
    values.filter((f) => !eigen.has(f.path)).map((f) => [f.path, f]),
  );
  const eigenDetectie = metConcepten ? (config.detectieVoor?.(eigenBestanden) ?? {}) : {};

  const meet = (concept: Pick<Concept, 'id' | 'detect'>): ConceptMatch => {
    const c = { ...concept, detect: eigenDetectie[concept.id] ?? concept.detect };
    if (c.detect.type === 'handmatig') {
      return { id: c.id, count: 0, used: false, plekken: [] };
    }
    if (c.detect.type === 'path') {
      const re = withoutGlobal(c.detect.pattern);
      const inhoud = c.detect.inhoud ? withoutGlobal(c.detect.inhoud) : null;
      // Een bibliotheek telt hier wel: een static/-map met alleen htmx.min.js
      // is bij fullstack nog steeds een static/-map. Een cursus die een map
      // niet wil zien (de addons van Godot), zet dat in zijn eigen patroon.
      const paden = allPaths.filter(
        (p) => re.test(p) && (!inhoud || inhoud.test(files[p]?.content ?? '')),
      );
      const used = paden.length > 0;
      if (!metPlekken) return { id: c.id, count: used ? 1 : 0, used };
      const plekken = paden
        .filter((p) => leesbaar.has(p))
        .slice(0, MAX_PLEKKEN)
        .map((bestand) => ({ bestand, regel: 1 }));
      return { id: c.id, count: used ? 1 : 0, used, plekken };
    }
    const { delen, perBestand } = c.detect;
    const soorten = c.detect.soorten === true && delen === true;
    const bron = c.detect.metCommentaar ? ruwByKind : textByKind;
    const kinds = c.detect.in ?? config.textKinds;
    const patroon = withGlobal(c.detect.pattern);
    const minimum = c.detect.minCount ?? 1;
    const gevonden = new Set<string>();
    // De onderdelen van het bestand met de meeste, voor `perBestand`.
    let meesteDelen = 0;
    const deelVan = (m: RegExpMatchArray): string | undefined => {
      if (delen === true) {
        const groep = m.slice(1).find((g) => g !== undefined && g !== '');
        // Een soort (een node van Godot) houdt zijn hoofdletters; een tag of
        // een event is in elke schrijfwijze hetzelfde onderdeel.
        return soorten ? groep : groep?.toLowerCase();
      }
      if (!delen) return undefined;
      const i = delen.findIndex((_, j) => m.groups?.[`d${j}`] !== undefined);
      return i === -1 ? undefined : delen[i];
    };
    const metDelen = (m: ConceptMatch): ConceptMatch =>
      delen ? { ...m, delen: Array.from(gevonden).sort((a, b) => a.localeCompare(b)) } : m;
    // Het meeste in één bestand, voor `perBestand`.
    let meesteInEen = 0;
    if (!metPlekken && !delen) {
      let n = 0;
      for (const kind of kinds) {
        for (const { content } of bron[kind] ?? []) {
          const hier = content.match(patroon)?.length ?? 0;
          n += hier;
          meesteInEen = Math.max(meesteInEen, hier);
        }
      }
      return { id: c.id, count: n, used: (perBestand ? meesteInEen : n) >= minimum };
    }
    let count = 0;
    const plekken: Plek[] = [];
    for (const kind of kinds) {
      for (const { path, content } of bron[kind] ?? []) {
        const treffers = Array.from(content.matchAll(patroon));
        const hier = new Set<string>();
        for (const m of treffers) {
          const deel = deelVan(m);
          if (deel) hier.add(deel);
        }
        for (const deel of hier) gevonden.add(deel);
        meesteDelen = Math.max(meesteDelen, hier.size);
        count += treffers.length;
        meesteInEen = Math.max(meesteInEen, treffers.length);
        if (!metPlekken || treffers.length === 0 || plekken.length >= MAX_PLEKKEN) continue;
        const posities = treffers.map((m) => m.index ?? 0);
        plekken.push(
          ...plekkenIn(path, beginsVan(path, content), posities, MAX_PLEKKEN - plekken.length),
        );
      }
    }
    const genoegDelen = (perBestand ? meesteDelen : gevonden.size) >= (c.detect.minDelen ?? 0);
    const used = (perBestand ? meesteInEen : count) >= minimum && genoegDelen;
    // Bij soorten is het aantal dat het rapport noemt het aantal soorten: twee
    // keer dezelfde node is één nieuwe node. De plekken blijven alle treffers.
    const aantal = soorten ? gevonden.size : count;
    const match: ConceptMatch = metPlekken
      ? { id: c.id, count: aantal, used, plekken }
      : { id: c.id, count: aantal, used };
    return metDelen(match);
  };

  const concepts = metConcepten ? config.concepts.map(meet) : [];
  const extra = metConcepten ? (config.extra ?? []).map(meet) : [];

  const warnings: string[] = [];
  // Wat de cursus zelf over de upload zegt, gaat voor de algemene melding:
  // bij alleen een export van een Godot-game stonden er eerst twee.
  const vanCursus = config.waarschuwingen?.(files) ?? [];
  // Met een projectoverzicht zegt het overzicht zelf dat er geen code is: een
  // project in Blender heeft die niet, en is geen verkeerde upload.
  if (tekstbestanden === 0 && vanCursus.length === 0 && !config.overzicht) {
    warnings.push(
      'Geen leesbare codebestanden gevonden — controleer of je de juiste map of zip hebt geüpload.',
    );
  }
  if (bibliotheken.length > 0) {
    // Per map, niet per bestand: een addon van Godot met 200 scripts was eerst
    // een melding van meerdere schermen, en een derde van de PDF.
    const lijst = bibliotheekMappen(bibliotheken);
    const namen =
      lijst.length === 1 ? lijst[0] : `${lijst.slice(0, -1).join(', ')} en ${lijst.at(-1)}`;
    warnings.push(
      `Niet meegeteld: ${namen}. ${lijst.length === 1 ? 'Dat is een bibliotheek' : 'Dat zijn bibliotheken'}, geen eigen code.`,
    );
  }
  warnings.push(...vanCursus);
  return {
    fileStats: { total: values.length, byKind, skippedTooLarge },
    ...(config.overzicht ? { overzicht: maakOverzicht(files, config, eigen) } : {}),
    concepts,
    extra,
    buitenLesstof:
      (opties.buitenLesstof ?? true) ? (config.buitenLesstof?.(eigenBestanden) ?? []) : [],
    samenhang:
      config.samenhang?.(eigenBestanden, files, { losseBestanden: opties.losseBestanden }) ?? [],
    warnings,
  };
}
