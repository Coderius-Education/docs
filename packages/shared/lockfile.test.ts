import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Van sommige pakketten mag er maar één versie in de workspace staan. Twee
// Reacts geven "Cannot read properties of null (reading 'useContext')", twee
// @codemirror/state "Unrecognized extension value in extension set": elk
// onderdeel draait dan tegen een andere kopie dan de pagina eromheen.
//
// Een PR van Dependabot hoogt een versie op waar hij genoemd staat, en laat
// in de lockfile de oude staan waar een bereik hem nog toelaat (de eerste
// run, december 2026: 20 testbestanden rood door twee Reacts). Is deze test
// rood op zo'n PR, herbouw de lockfile dan zoals de root-CLAUDE.md zegt
// (Afhankelijkheden bijwerken): in een schone map, vanaf die van main.

const lock = readFileSync(new URL('../../pnpm-lock.yaml', import.meta.url), 'utf8');
const pakketten = lock.slice(lock.indexOf('\npackages:\n'), lock.indexOf('\nsnapshots:\n'));

function versies(naam: string): string[] {
  const uit = new Set<string>();
  for (const m of pakketten.matchAll(/^ {2}'?((?:@[^@/'\s]+\/)?[^@'\s]+)@([^:'\s]+)'?:$/gm))
    if (m[1] === naam) uit.add(m[2]);
  return [...uit].sort();
}

const EEN_VERSIE = [
  'react',
  'react-dom',
  'scheduler',
  '@codemirror/state',
  '@codemirror/view',
  '@codemirror/language',
  '@lezer/common',
  '@lezer/highlight',
  'monaco-editor',
  // Twee Blockly's: de blokken van Leaphy zetten hun teksten in de ene, en de
  // pagina tekent met de andere (dependabot.test.ts).
  'blockly',
];

describe('pnpm-lock.yaml', () => {
  it('leest de lockfile', () => {
    // Zonder pakketten slaagt de test hieronder op niets.
    expect(pakketten.length).toBeGreaterThan(10000);
    expect(versies('react').length).toBeGreaterThan(0);
  });

  it.each(EEN_VERSIE)('heeft één versie van %s', (naam) => {
    expect(versies(naam), naam).toHaveLength(1);
  });

  it('onze eigen packages volgen de React van de catalog', () => {
    // Met alleen een peerDependency `*` hield de lockfile ze op de oude
    // React toen de catalog omhoog ging: daar kwamen de twee Reacts vandaan.
    // Als devDependency `catalog:` gaan ze mee, zonder `pnpm dedupe`.
    const PACKAGES = new URL('../', import.meta.url);
    const metReact = readdirSync(PACKAGES, { withFileTypes: true })
      .filter((f) => f.isDirectory())
      .map((f) => ({
        naam: f.name,
        json: JSON.parse(readFileSync(new URL(`${f.name}/package.json`, PACKAGES), 'utf8')),
      }))
      .filter((p) => p.json.peerDependencies?.react);
    expect(metReact.map((p) => p.naam)).toEqual(
      expect.arrayContaining(['checker', 'editor', 'python-runner', 'shared']),
    );
    for (const { naam, json } of metReact)
      for (const pakket of ['react', 'react-dom'])
        expect(json.devDependencies?.[pakket], `${naam}: ${pakket}`).toBe('catalog:');
  });
});
