import { type CommentaarTaal, zonderCommentaar } from './commentaar';
import type { CheckerConfig, ProjectFiles } from './types';

// Het projectoverzicht: wat zit er in dit project, zonder dat de nakijker de
// cursus kent. Per soort bestand hoeveel het er zijn en, voor tekst, hoeveel
// regels de leerling schreef en hoeveel daarvan commentaar is. Een nakijker
// met een conceptenlijst zegt wát een leerling toepaste; bij een vrij project
// (de meesterproef: Blender, C++, C#) is er geen lijst, en is dit het eerste
// wat een docent wil weten.
//
// Een lege regel telt nergens mee. Een regel met alleen commentaar is
// commentaar; een regel code met commentaar erachter is code.

export interface OverzichtBestand {
  pad: string;
  /** Kind-id uit config.classify. */
  soort: string;
  bytes: number;
  /** Regels zonder lege regels en commentaar; null als het bestand niet gelezen is. */
  regels: number | null;
  /** Regels met alleen commentaar; null als de taal onbekend is of het bestand niet gelezen. */
  commentaar: number | null;
  /** Een bibliotheek of iets anders dat niet van de leerling is: telt niet mee. */
  nietEigen: boolean;
}

export interface OverzichtSoort {
  id: string;
  label: string;
  /** Een programmeertaal: zijn regels tellen als regels code. */
  code: boolean;
  bestanden: number;
  /** Opgeteld over de eigen bestanden; null voor een soort die niet gelezen wordt. */
  regels: number | null;
  commentaar: number | null;
}

export interface Overzicht {
  /** Alleen soorten met bestanden: eerst de talen (meeste regels eerst), dan de rest. */
  soorten: OverzichtSoort[];
  /** Elk bestand, op pad. */
  bestanden: OverzichtBestand[];
  /** Het aantal mappen waarin eigen bestanden staan (de projectmap zelf telt mee). */
  mappen: number;
  /** De talen samen. */
  code: { bestanden: number; regels: number; commentaar: number };
  /** Hoeveel bestanden niet van de leerling zijn. */
  nietEigen: number;
}

/** Telt de regels van een tekst: code en commentaar apart, lege regels niet. */
export function telRegels(
  inhoud: string,
  taal?: CommentaarTaal,
): { regels: number; commentaar: number | null } {
  const ruw = inhoud.split('\n');
  const kaal = taal ? zonderCommentaar(inhoud, taal).split('\n') : ruw;
  let regels = 0;
  let commentaar = 0;
  for (let i = 0; i < ruw.length; i++) {
    if (ruw[i].trim() === '') continue;
    if ((kaal[i] ?? '').trim() === '') commentaar++;
    else regels++;
  }
  return { regels, commentaar: taal ? commentaar : null };
}

const mapVan = (pad: string) => (pad.includes('/') ? pad.slice(0, pad.lastIndexOf('/')) : '');

/**
 * Maakt het overzicht. `nietEigen` zijn de paden die de config als
 * bibliotheek herkende (zie analyze); een soort in `nietEigenSoorten` (een
 * build, wat een programma zelf aanmaakt) telt ook niet mee.
 */
export function maakOverzicht(
  files: ProjectFiles,
  config: CheckerConfig,
  nietEigen: ReadonlySet<string> = new Set(),
): Overzicht {
  const opties = config.overzicht ?? { code: [] };
  const code = new Set(opties.code);
  const nietEigenSoorten = new Set(opties.nietEigen ?? []);
  const tekst = new Set(config.textKinds);
  const labels = new Map(config.fileKinds.map((k) => [k.id, k.label]));

  const bestanden: OverzichtBestand[] = Object.values(files)
    .map((f) => {
      const vreemd = nietEigen.has(f.path) || nietEigenSoorten.has(f.kind);
      const gelezen = tekst.has(f.kind) && f.content !== null;
      const telling = gelezen
        ? telRegels(f.content as string, config.commentaar?.[f.kind])
        : { regels: null, commentaar: null };
      return { pad: f.path, soort: f.kind, bytes: f.sizeBytes, ...telling, nietEigen: vreemd };
    })
    .sort((a, b) => a.pad.localeCompare(b.pad));

  const perSoort = new Map<string, OverzichtSoort>();
  const mappen = new Set<string>();
  let vreemd = 0;
  for (const b of bestanden) {
    if (b.nietEigen) {
      vreemd++;
      continue;
    }
    mappen.add(mapVan(b.pad));
    let s = perSoort.get(b.soort);
    if (!s) {
      s = {
        id: b.soort,
        label: labels.get(b.soort) ?? b.soort,
        code: code.has(b.soort),
        bestanden: 0,
        regels: null,
        commentaar: null,
      };
      perSoort.set(b.soort, s);
    }
    s.bestanden++;
    if (b.regels !== null) s.regels = (s.regels ?? 0) + b.regels;
    if (b.commentaar !== null) s.commentaar = (s.commentaar ?? 0) + b.commentaar;
  }

  // De volgorde van fileKinds beslist bij een gelijke stand.
  const plek = new Map(config.fileKinds.map((k, i) => [k.id, i]));
  const soorten = [...perSoort.values()].sort(
    (a, b) =>
      Number(b.code) - Number(a.code) ||
      (a.code ? (b.regels ?? 0) - (a.regels ?? 0) : 0) ||
      (plek.get(a.id) ?? 0) - (plek.get(b.id) ?? 0),
  );

  const talen = soorten.filter((s) => s.code);
  return {
    soorten,
    bestanden,
    mappen: mappen.size,
    code: {
      bestanden: talen.reduce((n, s) => n + s.bestanden, 0),
      regels: talen.reduce((n, s) => n + (s.regels ?? 0), 0),
      commentaar: talen.reduce((n, s) => n + (s.commentaar ?? 0), 0),
    },
    nietEigen: vreemd,
  };
}

const aantal = (n: number, een: string, meer: string) => `${n} ${n === 1 ? een : meer}`;

function opsomming(namen: string[]): string {
  if (namen.length <= 1) return namen.join('');
  return `${namen.slice(0, -1).join(', ')} en ${namen[namen.length - 1]}`;
}

/** Het overzicht in een of twee zinnen, voor boven de tabel. */
export function samenvatting(o: Overzicht): string {
  const eigen = o.bestanden.length - o.nietEigen;
  const waar = o.mappen > 1 ? ` in ${o.mappen} mappen` : '';
  const zinnen = [`${aantal(eigen, 'bestand', 'bestanden')}${waar}.`];
  const talen = o.soorten.filter((s) => s.code);
  if (talen.length === 0) {
    zinnen.push('Geen code in een taal die deze pagina kent.');
  } else {
    const commentaar =
      o.code.commentaar > 0
        ? `, en ${aantal(o.code.commentaar, 'regel', 'regels')} commentaar`
        : '';
    zinnen.push(
      `${aantal(o.code.regels, 'regel', 'regels')} code in ${opsomming(talen.map((s) => s.label))}${commentaar}.`,
    );
  }
  return zinnen.join(' ');
}

/** Een grootte in bytes, leesbaar: 812 B, 3,4 kB, 1,2 MB. */
export function grootte(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  const komma = (n: number) => n.toFixed(1).replace('.', ',');
  if (bytes < 1000 * 1000) return `${komma(bytes / 1000)} kB`;
  return `${komma(bytes / (1000 * 1000))} MB`;
}
