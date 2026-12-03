// Types voor de huisstijl (index.js is plain CommonJS). De homepage leest er de
// kleur van elke cursus uit, voor de balken op /docent/niveaus.

type Schaal = Record<
  | 'primary'
  | 'primary-dark'
  | 'primary-darker'
  | 'primary-darkest'
  | 'primary-light'
  | 'primary-lighter'
  | 'primary-lightest'
  | 'on-primary',
  string
>;

export interface Cursus {
  id: string;
  label: string;
  tint: number;
  glyph: string;
}

export const NEUTRAAL: Record<
  'licht' | 'donker',
  Record<'achtergrond' | 'oppervlak' | 'inkt', string>
>;
export const GRIJS: Record<string, string>;
export const MARKEER: string;
export const CURSUSSEN: Cursus[];
export const CURSUS_KLEUREN: Record<string, { licht: Schaal; donker: Schaal }>;
export const LETTERS: Record<'tekst' | 'koppen' | 'code', string>;
