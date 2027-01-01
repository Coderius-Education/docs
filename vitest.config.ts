import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Plugin, transformWithOxc } from 'vite';
import { defineConfig } from 'vitest/config';

// Een site schrijft JSX ook in een `.js` (24 bestanden: de editor van play, de
// terminal van linux): Docusaurus vertaalt die bij de build. Vite leest een
// `.js` als gewone JavaScript. In een gewone run viel dat niet op, want de
// test die zo'n bestand importeert, vervangt het met vi.mock. `vitest related`
// (de job test in CI, bij een wijziging die niet alles draait) loopt de
// imports van elke test af zonder mocks, en stopte op het eerste `.js` met
// JSX: "Failed to parse source for import analysis". Dat was zo bij elke PR
// sinds PygbagRunner.test.tsx de CodeEditor van play importeert.
// vitest-js-met-jsx.test.ts legt elk `.js` in de repo langs deze stap.
export const JS_VAN_EEN_SITE = /\/sites\/(?:[^/?]+\/)+src\/[^?]+\.js$/;

export function jsMetJsx(): Plugin {
  return {
    name: 'coderius:js-met-jsx',
    enforce: 'pre',
    async transform(code, id) {
      const pad = id.split('?')[0];
      if (!JS_VAN_EEN_SITE.test(pad) || pad.includes('/node_modules/')) return null;
      const uit = await transformWithOxc(code, pad, {
        lang: 'jsx',
        jsx: { runtime: 'automatic' },
      });
      return { code: uit.code, map: uit.map };
    },
  };
}

// Vitest geeft elk testbestand standaard een eigen, schone omgeving: elk
// bestand laadt dan alles opnieuw wat het importeert. Met 387 bestanden was
// dat het grootste deel van de tijd: de hele suite duurde 54 s, terwijl de
// tests zelf samen 50 s rekenen op vier cores. De meeste tests lezen alleen
// lessen of rekenen iets uit, en zitten elkaar niet in de weg. Die delen nu
// een proces en wat daar al geladen is (project `gedeeld`, `isolate: false`):
// 33 s.
//
// Wat een ander bestand wel kan raken, draait apart, zoals eerst (project
// `apart`):
// - een componenttest (*.test.tsx) of een test met `@vitest-environment`: die
//   heeft een DOM, en onderdelen onthouden per module wat ze daar deden;
// - een test die `vi.` gebruikt. `vi.mock` vervangt een module alleen als die
//   nog niet geladen is: in een gedeeld proces had een eerder bestand de echte
//   al geladen, en viel store.test.ts van de editor om op "indexedDB is not
//   defined". Een nepklok of `vi.stubGlobal` die blijft staan, raakt het
//   volgende bestand.
// Welke bestanden dat zijn, leest deze config bij de start uit de bron
// (`MOET_APART`); een lijst met de hand loopt achter. Wie in watch-modus een
// test voor het eerst `vi.` geeft, start vitest opnieuw.
//
// Wat de regel niet ziet, is een test die een global of een pakket van buiten
// blijvend verandert zonder `vi` (`process.env`, een register in Blockly). De
// nachtelijke run draait het gedeelde project daarom ook in één proces en in
// een willekeurige volgorde (build.yml, stap Tests in een willekeurige
// volgorde). Valt een test alleen soms om, speel dat dan zo na:
//
//     pnpm exec vitest run --project gedeeld --maxWorkers=1 \
//       --sequence.shuffle.files --sequence.seed=<het getal uit het log>
//
// en maak de test zuiver, of geef hem een reden in `OOK_APART`.
export const MOET_APART = /\bvi\.[a-zA-Z]|@vitest-environment/;

/** Tests zonder `vi` en zonder DOM die toch een eigen omgeving nodig hebben, met de reden. */
export const OOK_APART: Record<string, string> = {};

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const NEP = join(ROOT, 'packages/shared/nep-docusaurus');
// Eén kopie, met het volle pad: pnpm geeft algoritmes een andere kopie van
// Docusaurus dan packages/shared. Een vi.mock in een test van algoritmes
// verving dan zijn eigen Link, en niet die van de gedeelde onderdelen.
const DOCUSAURUS = join(ROOT, 'packages/shared/node_modules/@docusaurus/core/lib/client/exports');
const NIET_IN = new Set(['node_modules', 'build', '__fixtures__']);

/** Elk *.test.ts onder packages/ en sites/, als pad vanaf de root. */
export function testsZonderDom(root = ROOT): string[] {
  const uit: string[] = [];
  const loop = (rel: string) => {
    for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
      if (e.name.startsWith('.') || NIET_IN.has(e.name)) continue;
      const pad = `${rel}/${e.name}`;
      if (e.isDirectory()) loop(pad);
      else if (e.name.endsWith('.test.ts')) uit.push(pad);
    }
  };
  loop('packages');
  loop('sites');
  return uit.sort();
}

/** De *.test.ts die een eigen omgeving krijgen. */
export function tsApart(root = ROOT): string[] {
  return testsZonderDom(root).filter(
    (pad) => pad in OOK_APART || MOET_APART.test(readFileSync(join(root, pad), 'utf8')),
  );
}

const NOOIT = ['**/node_modules/**', '**/build/**', '**/.docusaurus/**', '**/__fixtures__/**'];
const APART = tsApart();

// Bewust een brede include: elk *.test.ts in packages/ of sites/ telt mee. Een
// smalle lijst met mappen zou een nieuwe test buiten die mappen stilzwijgend
// overslaan terwijl `pnpm test` groen blijft — en daar hangen de site-builds
// nu aan.
//
// De tests staan bij de code die ze bewaken: de nakijk-checker en de
// conceptenlijsten per site, de oefenterminal van Linux, de editor-package (preview-builder,
// bestandsboom, paden) en de python-runner. Een componenttest heet *.test.tsx
// en zet bovenaan `// @vitest-environment jsdom`; de rest draait in node. De
// Docusaurus-pagina's zelf worden niet getest — die dekt `pnpm build` af.
export default defineConfig({
  plugins: [jsMetJsx()],
  // Docusaurus lost `@docusaurus/BrowserOnly` en co. op in zijn eigen bundler.
  // Een componenttest (*.test.tsx) heeft het pad nodig om hem te kunnen mocken.
  resolve: {
    alias: {
      '@docusaurus/BrowserOnly': join(DOCUSAURUS, 'BrowserOnly.js'),
      // Begrip (packages/shared/components/Begrip) gebruikt Link en de globale
      // data van zijn plugin; de test vervangt ze met vi.mock.
      '@docusaurus/Link': join(DOCUSAURUS, 'Link.js'),
      '@docusaurus/useGlobalData': join(DOCUSAURUS, 'useGlobalData.js'),
      // LesTabs (packages/shared/components/LesTabs) volgt het adres met
      // useLocation; de test vervangt de router met vi.mock.
      '@docusaurus/router': join(DOCUSAURUS, 'router.js'),
      // Het voorbeeld in de robotica-editor (WebMicroEditor/Voorbeeld) linkt
      // naar een les met de baseUrl ervoor; de test vervangt de hook.
      '@docusaurus/useBaseUrl': join(DOCUSAURUS, 'useBaseUrl.js'),
      // Wat alleen in de bundler van Docusaurus bestaat: voor een test van een
      // gedeeld onderdeel staat er een nagemaakte (packages/shared/nep-docusaurus).
      '@docusaurus/useDocusaurusContext': join(NEP, 'context.ts'),
      '@docusaurus/useBrokenLinks': join(NEP, 'useBrokenLinks.ts'),
      '@docusaurus/Head': join(NEP, 'door.tsx'),
      '@theme/Heading': join(NEP, 'Heading.tsx'),
      '@theme/Layout': join(NEP, 'Layout.tsx'),
      '@theme/MDXContent': join(NEP, 'door.tsx'),
      '@theme/Footer/LinkItem': join(NEP, 'LinkItem.tsx'),
      '@docusaurus/theme-common': join(NEP, 'theme-common.ts'),
      // Het onderdeel van het thema waar een wikkel uit packages/shared/theme omheen zit.
      '@theme-init/DocPaginator': join(NEP, 'thema.tsx'),
      '@theme-init/DocCard/Heading': join(NEP, 'thema.tsx'),
      '@theme-init/DocSidebarItems': join(NEP, 'thema.tsx'),
      '@theme-init/DocRoot/Layout/Main': join(NEP, 'thema.tsx'),
    },
  },
  test: {
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    projects: [
      {
        extends: true,
        test: {
          name: 'gedeeld',
          include: ['{packages,sites}/**/*.test.ts'],
          exclude: [...NOOIT, ...APART],
          isolate: false,
        },
      },
      {
        extends: true,
        test: {
          name: 'apart',
          include: ['{packages,sites}/**/*.test.tsx', ...APART],
          exclude: NOOIT,
        },
      },
    ],
    // `pnpm test:dekking`: de dekking van de python-runner, met een
    // ondergrens. De gewone `pnpm test` meet niets. De Python in recorder.ts
    // en turtle/module.ts staat als tekst in TypeScript en telt hier niet;
    // die draait in de node-tests in de echte Pyodide.
    coverage: {
      provider: 'v8',
      include: ['packages/python-runner/src/**'],
      exclude: [
        '**/*.test.{ts,tsx}',
        'packages/python-runner/src/nep-pyodide.ts',
        'packages/python-runner/src/pyodide-in-node.ts',
      ],
      reporter: ['text'],
      // Net onder de stand bij invoering (83% regels, 65% takken): een
      // daling valt op, een kleine schommeling niet. Gaat hij omhoog, zet de
      // grens dan mee.
      thresholds: {
        lines: 80,
        branches: 60,
      },
    },
  },
});
