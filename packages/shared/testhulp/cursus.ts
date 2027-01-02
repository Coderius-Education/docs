import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Een cursus met les-tabbladen, gelezen zoals de build hem in schermen
// verdeelt: met de keuzes van `lesTabs` uit zijn eigen config. Elke cursus had
// hier zijn eigen kopie van, en die liepen uiteen: de ene las een lijst wel en
// de andere niet. De regels die voor elke cursus gelden staan in
// elk-scherm.test.ts en tab-namen.test.ts; wat bij één cursus hoort, staat in
// zijn eigen schermen.test.ts. Alle drie lezen ze hiermee.
//
// wijzigingen.js herkent een test die lessen leest aan `leesCursus` en
// `leesCursussen`: hernoem je ze, pas dan ook de patronen daar aan.

const require = createRequire(import.meta.url);
const { schermenVan, blokken } = require('../plugins/les-schermen.js');
const { mdxParser } = require('../plugins/werkvormen.js');
const { docsMappen } = require('../meet-selectie.js');
const { alleSiteMappen } = require('../sites.js');

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const parse = await mdxParser();

export type Blok = {
  soort: 'tekst' | 'code' | 'veld' | 'tabel' | 'lijst' | 'antwoord' | 'vraag' | 'plaatje';
  tekst: string;
  inVraag?: boolean;
};
/** `tab` is het tabblad, `opTab` wat er in de rij op staat, `naam` met de stap erbij. */
export type Scherm = { les: string; tab: string; opTab: string; naam: string; blokken: Blok[] };
export type Opties = { eenScherm?: boolean; stapNaam?: boolean; volScherm?: boolean };
/** `naam` is het pad in de site, zonder `docs/` ervoor. */
export type Les = { naam: string; bron: string; schermen: Scherm[] };
export type Cursus = {
  id: string;
  /** De map van de site op schijf. */
  map: string;
  opties: Opties;
  /** Elke pagina; een pagina met `les_tabs: false` heeft geen schermen. */
  lessen: Les[];
  /**
   * De delen (`_delen/…`) die een pagina importeert, elk als één scherm: wat een
   * zin aanwijst, staat dan minstens in hetzelfde deel.
   */
  delen: Les[];
  /** De schermen van alle lessen. */
  schermen: Scherm[];
};

/** De onderdelen die de leerling ziet of gebruikt zonder dat er tekst of code staat. */
const VELDEN = [
  // Oefenvelden
  ...['CodeEditor', 'CodeExercise', 'PythonPlayground', 'PyRunner', 'PygbagRunner'],
  ...['LinuxTerminal', 'GitSimulator', 'InlineEditor', 'WokwiSimulator'],
  // Modellen, schema's en kaarten
  ...['AlgorithmModel', 'HanoiGame', 'GameTree'],
  ...['Blokken', 'ObjViewer', 'SensorSimulator', 'ServoSchijf', 'Onderdelenlijst'],
  ...['Keuzekaarten', 'VerzoekCyclus', 'DevtoolsPaneel', 'NetwerkTabel', 'ConsoleRegels'],
  ...['Routekaart', 'WaarBenJe', 'Gastenboek', 'Gelukt'],
];

/** De keuzes van `lesTabs` in de config: `true`, of `{ stapNaam: true, … }`. */
function optiesVan(config: string): Opties | null {
  const waarde = /^\s*lesTabs:\s*(true|\{[^}]*\})/m.exec(config)?.[1];
  if (!waarde) return null;
  const opties: Opties = {};
  for (const sleutel of ['eenScherm', 'stapNaam', 'volScherm'] as const)
    if (new RegExp(`\\b${sleutel}: true\\b`).test(waarde)) opties[sleutel] = true;
  return opties;
}

const bestanden = (map: string): string[] =>
  readdirSync(map, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory()
      ? bestanden(join(map, f.name))
      : /\.mdx?$/.test(f.name)
        ? [join(map, f.name)]
        : [],
  );

/** De schermen van één bron, met de keuzes van de cursus. */
export const schermenUit = (
  bron: string,
  opties: Opties = {},
  velden: string[] = VELDEN,
): Scherm[] => schermenVan(bron, parse, { velden, ...opties });

function lees(id: string, map: string): Cursus | null {
  const pad = join(map, 'docusaurus.config.ts');
  if (!existsSync(pad)) return null;
  const config = readFileSync(pad, 'utf8');
  const opties = optiesVan(config);
  if (!opties) return null;
  const lessen: Les[] = [];
  const delen: Les[] = [];
  for (const docs of docsMappen(config).filter((d: string) => existsSync(join(map, d))))
    for (const bestand of bestanden(join(map, docs))) {
      const naam = relative(map, bestand).replace(/^docs\//, '');
      const bron = readFileSync(bestand, 'utf8');
      if (/(^|\/)_/.test(naam)) {
        const deel = { les: naam, tab: '', opTab: '', naam: 'deel' };
        const inhoud: Blok[] = blokken(parse(bron).children, VELDEN);
        delen.push({ naam, bron, schermen: [{ ...deel, blokken: inhoud }] });
      } else {
        const schermen = schermenUit(bron, opties).map((s) => ({ ...s, les: naam }));
        lessen.push({ naam, bron, schermen });
      }
    }
  return { id, map, opties, lessen, delen, schermen: lessen.flatMap((les) => les.schermen) };
}

const gelezen = new Map<string, Cursus | null>();
const uitDeKast = (id: string, dir: string) => {
  if (!gelezen.has(id)) gelezen.set(id, lees(id, join(ROOT, dir)));
  return gelezen.get(id) ?? null;
};

/** Elke cursus met les-tabbladen. */
export const leesCursussen = (): Cursus[] =>
  alleSiteMappen().flatMap(({ id, dir }: { id: string; dir: string }) => uitDeKast(id, dir) ?? []);

/** Eén cursus. Zonder les-tabbladen is er niets te lezen, en zou elke test erna groen zijn. */
export function leesCursus(id: string): Cursus {
  const site = alleSiteMappen().find((s: { id: string }) => s.id === id);
  const cursus = site && uitDeKast(id, site.dir);
  if (!cursus) throw new Error(`${id} heeft geen les-tabbladen (lesTabs in docusaurus.config.ts)`);
  return cursus;
}

/** Ziet de leerling dit blok zonder de tekst te lezen? Een uitklapblok is dicht. */
export const isTeZien = (b: Blok): boolean => b.soort !== 'tekst' && b.soort !== 'antwoord';

/** De tabbladen van een les in volgorde, met twee tabbladen van dezelfde naam als twee. */
export const tabsVan = (schermen: Scherm[]): string[] =>
  schermen.map((s) => s.tab).filter((tab, i, alle) => tab !== alle[i - 1]);

/** Zo staat een scherm in een foutmelding, met het begin van de zin. */
export const waar = (s: Scherm, tekst?: string): string =>
  `${s.les} | ${s.naam}${tekst === undefined ? '' : `: ${tekst.trim().slice(0, 80)}`}`;
