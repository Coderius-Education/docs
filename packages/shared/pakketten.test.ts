import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Een package dat Docusaurus als peer heeft, krijgt hem van pnpm erbij
// geïnstalleerd, en die kopie hangt aan de TypeScript die pnpm voor het
// package vindt. Zonder eigen typescript was dat de ene keer 5.6 (van de
// cursussen) en de andere keer 5.9 (van sites/home): twee keer `pnpm install`
// op dezelfde bestanden gaf een lockfile met 4 en een met 6 varianten van
// @docusaurus/core (december 2026, bij de eerste PR's van Dependabot). Elke
// extra variant is een extra kopie van Docusaurus in node_modules. Met
// typescript uit de catalog is de uitkomst elke keer dezelfde, en gelijk aan
// die van de cursussen.

const PACKAGES = new URL('../', import.meta.url);

const pakketten = readdirSync(PACKAGES, { withFileTypes: true })
  .filter((f) => f.isDirectory())
  .map((f) => ({
    naam: f.name,
    json: JSON.parse(readFileSync(new URL(`${f.name}/package.json`, PACKAGES), 'utf8')) as {
      peerDependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    },
  }));

describe('de packages van de workspace', () => {
  it('een package met Docusaurus als peer heeft typescript uit de catalog', () => {
    const metPeer = pakketten.filter((p) => p.json.peerDependencies?.['@docusaurus/core']);
    // Zonder zulke packages slaagt de test op niets.
    expect(metPeer.map((p) => p.naam).sort()).toEqual(
      expect.arrayContaining(['checker', 'editor', 'python-runner', 'shared']),
    );
    const zonder = metPeer
      .filter((p) => p.json.devDependencies?.typescript !== 'catalog:')
      .map((p) => p.naam);
    expect(zonder).toEqual([]);
  });
});
