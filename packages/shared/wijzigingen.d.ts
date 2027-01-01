export type Bereik = [number, number];
export type Bestanden = Record<string, Bereik[]>;

export type Runner = { draaien: boolean; alles: boolean };

export type Plan = {
  versie: 1;
  base: string | null;
  volledig: boolean;
  reden: string;
  bestanden: Bestanden;
  sites: string[];
  ongewijzigd: string[];
  pakketten: string[];
  jobs: {
    test: boolean;
    checks: boolean;
    lint: boolean;
    tekst: boolean;
    crosslinks: boolean;
    browser: boolean;
    terminal: boolean;
  };
  /**
   * De cursussen met les-tabbladen die de job `schermen` meet. `alles`: de
   * meting zelf veranderde, dus elke cursus met tabbladen, helemaal.
   * `viaPakket`: per cursus een gewijzigd bestand in een package waar hij van
   * afhangt; dan meet de job de hele cursus.
   */
  schermen: { sites: string[]; alles: boolean; viaPakket: Record<string, string> };
  runners: Record<string, Runner>;
  tekst: { alles: boolean; bestanden: string[] };
  vitest: { alles: boolean; bestanden: string[] };
};

export type Gewijzigd = Pick<Plan, 'volledig' | 'bestanden'> & Partial<Pick<Plan, 'runners'>>;

export declare const HEEL_BESTAND: Bereik;
export declare const GLOBAAL: string[];
export declare const PER_JOB: Record<
  'vitest' | 'lint' | 'tekst' | 'crosslinks' | 'browser' | 'terminal' | 'schermen',
  string[]
>;
export declare const RUNNERS: Record<string, { site: string; leest: string[]; alles: string[] }>;
/** De runners met een eigen job in build.yml; de rest draait samen in `blokken`. */
export declare const EIGEN_JOB: string[];
/** Moet de job `blokken` draaien: is een runner zonder eigen job nodig? */
export declare function blokkenNodig(p: Pick<Plan, 'runners'>): boolean;
export declare function parseDiff(diff: string): Bestanden;
export declare function overlapt(
  bereiken: Bereik[] | undefined,
  start: number,
  eind?: number,
): boolean;
export declare function binnenWijziging(
  gewijzigd: Partial<Gewijzigd>,
  pad: string,
  start: number,
  eind?: number,
): boolean;
export declare function opGewijzigdeRegels<M extends { regel: number; eind?: number }>(
  meldingen: M[],
  bereiken: Bereik[] | undefined,
): M[];
export declare function runnerAlles(gewijzigd: Partial<Gewijzigd>, naam: string): boolean;
export declare function isGlobaal(pad: string): boolean;
export declare function ciKeuze(invoer: {
  event: string;
  volledig: boolean;
  base?: string;
  ref?: string;
  gekozen?: string;
}): { volledig: boolean; reden?: string; base?: string };
export declare const MAX_BESTANDEN: number;
/** Reden voor een volledige run op grond van alleen de bestandsnamen, of null. */
export declare function volledigOpNamen(namen: string[], max?: number): string | null;
export declare function workspaceAfhankelijkheden(
  pakketten: Record<string, { naam: string; deps: string[] }>,
  dir: string,
): string[];
export declare function plan(invoer: {
  bestanden: Bestanden;
  geraakt: string[];
  alleMappen: string[];
  sites: { id: string; dir: string }[];
  tests: { pad: string; tekst: string }[];
  volledig?: boolean;
  reden?: string;
  base?: string | null;
  metTabbladen?: string[];
  afhankelijkheden?: Record<string, string[]>;
}): Plan;
/** Zet deze docusaurus.config.ts de les-tabbladen aan (een ware `lesTabs`)? */
export declare function heeftLesTabs(bron: string): boolean;
/** De cursussen met les-tabbladen, in de volgorde van `sites`. */
export declare function cursussenMetTabbladen(
  sites: { id: string; dir: string }[],
  leesConfig: (dir: string) => string | null,
): string[];
/** Zoveel lespagina's meet één runner van de job `schermen`. */
export declare const LESSEN_PER_DEEL: number;
/** Zoveel runners hoogstens voor één cursus. */
export declare const MAX_DELEN: number;
/** Zoveel delen van de job `schermen` hoogstens samen. */
export declare const MAX_SCHERMEN: number;
/** Zoveel telt een pagina zonder tabbladen bij het verdelen over de runners. */
export declare const GEWICHT_ZONDER_TABS: number;
/** Hoe zwaar een lespagina telt: 1 met tabbladen, anders GEWICHT_ZONDER_TABS. */
export declare function lesGewicht(bron: string): number;
/** De sites waarvan de job `voorraad` de build in de cache zet. */
export declare function voorraadSites(p: Plan): string[];
/** De matrix van de job `schermen`: een hele cursus in meer delen. */
export declare function schermenMatrix(
  p: Plan,
  opties: {
    siteMappen: Record<string, string>;
    lesAantallen: Record<string, number>;
    leesBron?: (pad: string) => string | null;
  },
): { site: string; deel: number; delen: number }[];
/** Zoveel jobs draait GitHub tegelijk voor deze repo. */
export declare const TEGELIJK: number;
/** De jobs die naast de builds en het meten lang een runner bezet houden. */
export declare const LANGE_JOBS: number;
/** Zoveel builds en delen samen meet `schermen-direct` hoogstens. */
export declare const MAX_DIRECT: number;
/** Meet deze run de schermen direct, zonder op de job `build` te wachten? */
export declare function schermenDirect(p: Plan, matrix: { site: string }[]): boolean;
/** Hoeveel jobs van `voorraad` tegelijk draaien: wat er op de runners over is, minstens de helft. */
export declare function voorraadTegelijk(p: Plan, matrix: { site: string }[]): number;
