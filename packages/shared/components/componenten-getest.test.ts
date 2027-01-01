import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Een onderdeel in packages/shared staat in elke cursus: een fout erin ook.
// Bij de eerste telling had de helft geen enkele test, en elk van de fouten
// die toen boven kwam (de privacypagina zonder bezwaarknop, een keuzelijst
// zonder namen voor zijn groepen) zat in die helft.

const SHARED = join(__dirname, '..');

/** Onderdelen zonder componenttest, met de reden. */
const ZONDER: Record<string, string> = {
  'components/OudeOpslag/OverzettenPagina':
    'alleen een pagina om Overzetten heen, met een require die pas in de browser loopt',
};

const bestanden = (map: string) =>
  readdirSync(join(SHARED, map), { recursive: true, encoding: 'utf8' }).map(
    (f) => `${map}/${f.replaceAll('\\', '/')}`,
  );
const alle = [...bestanden('components'), ...bestanden('theme')];
const onderdelen = alle
  .filter((f) => /\.[jt]sx$/.test(f) && !f.includes('.test.') && !f.endsWith('/titel.jsx'))
  .map((f) => f.replace(/(\/index)?\.[jt]sx$/, ''));
const tests = alle.filter((f) => f.endsWith('.test.tsx'));

/** Wat een test laadt: zijn eigen imports, en wat die onderdelen weer laden. */
function geladen(vanaf: string[]): Set<string> {
  const uit = new Set<string>();
  const rij = [...vanaf];
  for (let f = rij.pop(); f; f = rij.pop()) {
    const map = join(f, '..');
    for (const [, doel] of readFileSync(join(SHARED, f), 'utf8').matchAll(
      /(?:from|import|import\()\s*'(\.[^']*)'/g,
    )) {
      const basis = join(map, doel);
      for (const eind of ['.tsx', '.jsx', '/index.tsx', '/index.jsx']) {
        const pad = `${basis}${eind}`.replace(/\/\//g, '/');
        const naam = pad.replace(/(\/index)?\.[jt]sx$/, '');
        if (!existsSync(join(SHARED, pad)) || uit.has(naam)) continue;
        uit.add(naam);
        rij.push(pad);
      }
    }
  }
  return uit;
}

describe('gedeelde onderdelen', () => {
  it('elk onderdeel wordt door een componenttest getoond', () => {
    expect(onderdelen.length).toBeGreaterThan(40);
    const getest = geladen(tests);
    expect(onderdelen.filter((o) => !getest.has(o) && !(o in ZONDER))).toEqual([]);
  });

  it('de uitzonderingen bestaan nog, en zijn er nog een', () => {
    const getest = geladen(tests);
    for (const o of Object.keys(ZONDER)) {
      expect(onderdelen, o).toContain(o);
      expect(getest.has(o), `${o} heeft nu een test: haal hem uit ZONDER`).toBe(false);
    }
  });
});
