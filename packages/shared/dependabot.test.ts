import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Dependabot opent elke maand pull requests voor nieuwere versies
// (.github/dependabot.yml). Wat daar met een reden staat, pint deze test
// vast: wie de regel weghaalt, krijgt een PR die groen kan zijn en toch iets
// stukmaakt dat geen test ziet. Het bestand wordt als tekst gelezen, zonder
// YAML-parser, net als build.yml in ci-setup.test.ts.

const ROOT = new URL('../../', import.meta.url);
const lees = (pad: string) => readFileSync(new URL(pad, ROOT), 'utf8');

const config = lees('.github/dependabot.yml');
const zonderCommentaar = config
  .split('\n')
  .filter((regel) => !/^\s*#/.test(regel))
  .join('\n');

/** Het blok van één ecosysteem: van zijn regel tot het volgende ecosysteem. */
function ecosysteem(naam: string): string {
  const begin = zonderCommentaar.indexOf(`- package-ecosystem: ${naam}\n`);
  expect(begin, `ecosysteem ${naam}`).toBeGreaterThan(-1);
  const rest = zonderCommentaar.slice(begin + 1);
  const eind = rest.indexOf('\n  - package-ecosystem: ');
  return eind === -1 ? rest : rest.slice(0, eind);
}

/** De regels van een lijst onder een sleutel, tot de inspringing terugvalt. */
function lijst(blok: string, sleutel: string): string[] {
  const regels = blok.split('\n');
  const i = regels.findIndex((r) => r.trim() === `${sleutel}:`);
  if (i === -1) return [];
  const diepte = regels[i].search(/\S/);
  const uit: string[] = [];
  for (const regel of regels.slice(i + 1)) {
    if (regel.trim() === '') continue;
    if (regel.search(/\S/) <= diepte) break;
    uit.push(regel.trim());
  }
  return uit;
}

const naam = (regel: string) => regel.replace(/^- /, '').replace(/^'(.*)'$/, '$1');

describe('dependabot.yml', () => {
  const npm = ecosysteem('npm');
  const actions = ecosysteem('github-actions');

  it('kijkt maandelijks, voor de hele workspace en voor de actions', () => {
    for (const blok of [npm, actions]) expect(blok).toMatch(/\n {6}interval: monthly\n/);
    expect(npm).toMatch(/\n {4}directory: \/\n/);
  });

  it('laat Pyodide staan: die upgrade is een eigen procedure', () => {
    // De wheels, de Python-versie van de blokrunners en de service worker
    // van play gaan mee (root-CLAUDE.md, Pyodide). Een PR van Dependabot
    // kan de wheels ook niet committen: zijn token mag niet schrijven.
    const regels = lijst(npm, 'ignore');
    const i = regels.indexOf('- dependency-name: pyodide');
    expect(i, 'pyodide onder ignore').toBeGreaterThan(-1);
    // Zonder update-types eronder: elke versie, niet alleen de grote.
    expect(regels[i + 1] ?? '').not.toMatch(/^update-types:/);
    expect(lees('pnpm-workspace.yaml')).toMatch(/^ {2}pyodide: \d/m);
  });

  it('houdt elk @docusaurus-pakket in één groep, buiten de groep met de rest', () => {
    // De catalog zet ze alle op dezelfde versie; een PR die er één ophoogt,
    // bouwt niet.
    const docusaurus = lijst(npm.slice(npm.indexOf('      docusaurus:')), 'patterns').map(naam);
    expect(docusaurus).toEqual(['@docusaurus/*']);
    const klein = npm.slice(npm.indexOf('      klein:'));
    expect(lijst(klein, 'patterns').map(naam)).toEqual(['*']);
    expect(lijst(klein, 'exclude-patterns').map(naam)).toContain('@docusaurus/*');
    const catalog = [
      ...lees('pnpm-workspace.yaml').matchAll(/^ {2}'(@docusaurus\/[^']+)': (\S+)$/gm),
    ];
    expect(catalog.length).toBeGreaterThan(5);
    expect(new Set(catalog.map((m) => m[2])).size, 'één versie voor heel Docusaurus').toBe(1);
  });

  it('de lockfile heeft één Docusaurus, die van de catalog', () => {
    // De eerste PR van Dependabot (3.10.1 naar 3.10.2) hoogde de catalog op,
    // maar liet in de lockfile de oude versie staan waar een bereik hem nog
    // toeliet: de `*` van onze eigen packages en wat
    // @easyops-cn/docusaurus-search-local meeneemt. Twee Docusaurussen door
    // elkaar: de build van robotica stopte met "Invalid
    // name=docusaurus-plugin-content-docs version number=3.10.1". Is deze
    // test rood op een PR van Dependabot: draai op die branch `pnpm install`
    // en `pnpm dedupe`, en commit de lockfile.
    const catalog = lees('pnpm-workspace.yaml').match(/^ {2}'@docusaurus\/core': (\S+)$/m)?.[1];
    expect(catalog).toMatch(/^\d+\.\d+\.\d+$/);
    // Elk @docusaurus-pakket loopt met core mee, op react-loadable na: dat
    // heeft een eigen nummering (6.x). Op naam uitgezonderd, niet op
    // hoofdversie: een Docusaurus 2 die een bereik als `^2 || ^3` binnenhaalt,
    // is ook een tweede Docusaurus.
    const EIGEN_NUMMERING = ['react-loadable'];
    const versies = new Set(
      [...lees('pnpm-lock.yaml').matchAll(/^ {2}'@docusaurus\/([a-z-]+)@(\d+\.\d+\.\d+)[('"]/gm)]
        .filter((m) => !EIGEN_NUMMERING.includes(m[1]))
        .map((m) => m[2]),
    );
    expect([...versies]).toEqual([catalog]);
  });

  it('onze eigen packages volgen de Docusaurus van de catalog', () => {
    // Met alleen een peerDependency `*` hield de lockfile ze op de oude
    // versie; als devDependency `catalog:` gaan ze mee met de catalog.
    const pakketten = readdirSync(fileURLToPath(new URL('packages', ROOT)), { withFileTypes: true })
      .filter((f) => f.isDirectory())
      .map((f) => ({ naam: f.name, json: JSON.parse(lees(`packages/${f.name}/package.json`)) }))
      .filter((p) => p.json.peerDependencies?.['@docusaurus/core']);
    expect(pakketten.map((p) => p.naam)).toEqual(
      expect.arrayContaining(['shared', 'checker', 'editor', 'python-runner']),
    );
    for (const { naam: pakket, json } of pakketten)
      expect(json.devDependencies?.['@docusaurus/core'], pakket).toBe('catalog:');
  });

  it('zet alleen kleine versies samen in één PR', () => {
    const klein = npm.slice(npm.indexOf('      klein:'));
    expect(lijst(klein, 'update-types').map(naam)).toEqual(['minor', 'patch']);
  });

  it('opent geen PR voor een grote versie van het fundament', () => {
    const regels = lijst(npm, 'ignore');
    for (const pakket of ['@docusaurus/*', 'react', 'react-dom', 'typescript', '@biomejs/biome']) {
      const i = regels.findIndex((r) => naam(r.replace('dependency-name: ', '')) === pakket);
      expect(i, pakket).toBeGreaterThan(-1);
      expect(regels[i + 1], pakket).toBe("update-types: ['version-update:semver-major']");
    }
  });

  it('laat Blockly op de versie van de Leaphy-blokken', () => {
    // De PR naar Blockly 13 (januari 2027) hield Blockly 12 in de lockfile
    // voor leaphy-blocks. De blokken laadden, en alle tests waren groen, maar
    // in Kies een uitbreiding stond er geen "anders" meer op het blok.
    const regels = lijst(npm, 'ignore');
    const i = regels.indexOf('- dependency-name: blockly');
    expect(i, 'blockly onder ignore').toBeGreaterThan(-1);
    expect(regels[i + 1]).toBe("update-types: ['version-update:semver-major']");
  });

  it('houdt de homepage op SvelteKit 2: een grote versie is een eigen stap', () => {
    // Dependabot bood SvelteKit 3 en adapter-static 4 elk in een eigen PR aan.
    // De een vraagt de ander, en SvelteKit 3 leest svelte.config.js niet meer:
    // beide waren rood. Kleine versies van SvelteKit 2 blijven komen.
    const regels = lijst(npm, 'ignore');
    for (const pakket of ['@sveltejs/kit', '@sveltejs/adapter-static']) {
      const i = regels.indexOf(`- dependency-name: '${pakket}'`);
      expect(i, `${pakket} onder ignore`).toBeGreaterThan(-1);
      expect(regels[i + 1]).toBe("update-types: ['version-update:semver-major']");
    }
  });

  it("houdt de letters van de logo's op de versie met .woff", () => {
    // De PR met versie 6 was rood: het script dat de logo's tekent, vond zijn
    // bestanden niet meer.
    const regels = lijst(npm, 'ignore');
    const i = regels.indexOf("- dependency-name: '@fontsource/*'");
    expect(i, '@fontsource/* onder ignore').toBeGreaterThan(-1);
    expect(regels[i + 1]).toBe("update-types: ['version-update:semver-major']");
    expect(regels.some((r) => r.includes('@fontsource-variable'))).toBe(false);
  });

  it('laat Monaco staan: de kopie in packages/editor gaat niet vanzelf mee', () => {
    // De eerste PR van Dependabot zette 0.52 op 0.58: een andere opbouw van
    // de distributie, en monaco-kopie.test.ts vond zijn bestanden niet meer.
    const regels = lijst(npm, 'ignore');
    const i = regels.indexOf('- dependency-name: monaco-editor');
    expect(i, 'monaco-editor onder ignore').toBeGreaterThan(-1);
    expect(regels[i + 1] ?? '').not.toMatch(/^update-types:/);
  });

  it('houdt xterm en zijn addons bij elkaar, buiten de groep met de rest', () => {
    // De eerste run hoogde @xterm/addon-fit op naar 0.11 (voor xterm 6),
    // terwijl de oefenterminal van linux op xterm 5 staat: de addon rekent de
    // breedte van de schuifbalk dan anders uit dan xterm hem tekent. CI zag
    // het niet.
    const xterm = npm.slice(npm.indexOf('      xterm:'), npm.indexOf('      klein:'));
    expect(lijst(xterm, 'patterns').map(naam)).toEqual(['@xterm/*']);
    expect(lijst(xterm, 'update-types')).toEqual([]);
    const klein = npm.slice(npm.indexOf('      klein:'));
    expect(lijst(klein, 'exclude-patterns').map(naam)).toContain('@xterm/*');

    // Welke addon-fit bij welke xterm hoort. Een nieuwe xterm: zoek in de
    // release van xterm op welke addon erbij uitkwam, en zet hem erbij.
    const HOORT_BIJ: Record<string, string> = { '5': '0.10', '6': '0.11' };
    const linux = JSON.parse(lees('sites/informatica/linux/package.json')).dependencies;
    const hoofd = linux['@xterm/xterm'].match(/\d+/)?.[0] ?? '';
    expect(HOORT_BIJ[hoofd], `xterm ${hoofd}`).toBeDefined();
    expect(linux['@xterm/addon-fit'].startsWith(`^${HOORT_BIJ[hoofd]}.`), 'addon-fit').toBe(true);
  });

  it('noemt elke map met een eigen action', () => {
    // `/` is alleen .github/workflows: een action in .github/actions/ die
    // hier niet staat, houdt stil zijn oude versies van checkout en cache.
    const mappen = lijst(actions, 'directories').map(naam);
    expect(mappen).toContain('/');
    const eigen = readdirSync(fileURLToPath(new URL('.github/actions', ROOT)), {
      withFileTypes: true,
    })
      .filter((f) => f.isDirectory())
      .map((f) => `/.github/actions/${f.name}`);
    expect(eigen.length).toBeGreaterThan(0);
    for (const map of eigen) expect(mappen).toContain(map);
  });
});
