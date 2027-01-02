import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Een oefenveld is waar een leerling elke les in werkt, en de velden van
// web, algoritmes, linux en de speeltuin van play hadden geen test die ze
// echt opende: alleen hun rekenwerk werd getest. In elk van de vier zat een
// fout die een leerling kon tegenkomen. Elk veld heeft daarom een test die
// het toont en gebruikt. (De planner van CI, wijzigingen.js, draait deze test
// bij elke wijziging onder sites/informatica, omdat hij die map noemt.)

const ROOT = join(__dirname, '../../..');

/**
 * Waaraan je een oefenveld herkent: het bewaart werk, toont de tip, staat naast
 * de les, of heeft de knoppen van de Online Editor (het kleine veld van ctf
 * bewaart zijn werk zelf, en had zo tot januari 2027 ongemerkt geen test).
 */
const VELD = /\buseOpslag(?:<\w+>)?\(|\buseLesHulp\(|<LesNaast\b|<RunControls\b/;
/** De onderdelen waar een veld van gemaakt is. */
const GEEN_VELD = ['packages/shared/'];

const bestanden = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], {
  cwd: ROOT,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
})
  .split('\n')
  .filter((f) => /^(?:packages|sites)\/.*\/src\/.*\.(?:[jt]sx?)$/.test(f));
const isTest = (f: string) => /\.test\.tsx?$/.test(f);
const lees = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const velden = bestanden.filter(
  (f) => !isTest(f) && !GEEN_VELD.some((g) => f.startsWith(g)) && VELD.test(lees(f)),
);

/** Wat de componenttests laden met een gewoon pad, ook via een onderdeel ertussen. */
function geladen(): Set<string> {
  const uit = new Set<string>();
  const rij = bestanden.filter((f) => isTest(f) && lees(f).includes('@testing-library/react'));
  for (let f = rij.pop(); f; f = rij.pop()) {
    for (const [, doel] of lees(f).matchAll(/(?:from|import\()\s*'(\.[^']*)'/g)) {
      const basis = join(dirname(f), doel);
      for (const eind of [
        '',
        '.tsx',
        '.ts',
        '.jsx',
        '.js',
        '/index.tsx',
        '/index.jsx',
        '/index.js',
      ])
        if (/\.[jt]sx?$/.test(basis + eind) && existsSync(join(ROOT, basis + eind))) {
          if (!uit.has(basis + eind)) rij.push(basis + eind);
          uit.add(basis + eind);
        }
    }
  }
  return uit;
}

describe('oefenvelden', () => {
  it('elk veld wordt door een test geopend', () => {
    // Web, algoritmes, linux, play (twee) en de twee van python.
    expect(velden.length).toBeGreaterThanOrEqual(7);
    const getest = geladen();
    expect(velden.filter((f) => !getest.has(f))).toEqual([]);
  });
});
