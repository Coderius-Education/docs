import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

// Docusaurus 3.10.2 herkent een emoji vooraan het label van een
// overzichtskaart met /^\p{RGI_Emoji}$/v. De v-vlag kent Chrome pas vanaf 112,
// en .browserslistrc belooft ook Chrome 109: daar gooit elke overzichtspagina
// een SyntaxError. De vertaler zet de regex niet om, en node kent de vlag
// wel, dus geen andere test ziet het. plugins/geen-emoji.js zet in de bundel
// een versie op die plek die nooit een emoji vindt.
//
// Wat hier niet na te spelen is: een browser zonder v-vlag. Met de hand
// gecontroleerd in Chromium met een RegExp die de vlag weigert (de
// overzichtspagina's van ctf en play, voor en na).

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const require = createRequire(import.meta.url);
const geenEmoji = require('./plugins/geen-emoji');
const { resolvePackageDir } = require('./plugins/transpile-shared');
const { createConfig } = require('./config');

const SITE = join(ROOT, 'sites/informatica/play');
const vanSite = createRequire(join(SITE, 'package.json'));

/** De map van een pakket van Docusaurus, zoals het thema van een site hem vindt. */
function pakket(naam: string): string {
  const preset = resolvePackageDir('@docusaurus/preset-classic', SITE);
  const map = resolvePackageDir(naam, preset) ?? resolvePackageDir(naam, SITE);
  expect(map, naam).toBeTruthy();
  return map as string;
}

function jsIn(map: string): string[] {
  return readdirSync(map, { withFileTypes: true, recursive: true })
    .filter((f) => f.isFile() && f.name.endsWith('.js'))
    .map((f) => join(f.parentPath, f.name));
}

// Een regex met de v-vlag: als literal (/…/v.test(…)) of via RegExp(…, 'v').
const V_VLAG =
  /\\p\{RGI_|\/[dgimsuy]*v[dgimsuy]*\s*\.\s*(?:test|exec)\(|RegExp\([^)]*,\s*['"][dgimsuy]*v[dgimsuy]*['"]\)/;

// Wat van Docusaurus in de browser draait: het thema, en de client-kant van
// de kern en de inhoud-plugins.
const IN_DE_BROWSER: [string, string][] = [
  ['@docusaurus/theme-common', 'lib'],
  ['@docusaurus/theme-classic', 'lib'],
  ['@docusaurus/core', 'lib/client'],
  ['@docusaurus/plugin-content-docs', 'lib/client'],
  ['@docusaurus/plugin-content-blog', 'lib/client'],
];

const origineel = join(pakket('@docusaurus/theme-common'), 'lib/utils/emojiUtils.js');

describe('de emoji-herkenning van Docusaurus', () => {
  it('elk bestand met een v-vlag-regex wordt in de bundel vervangen', () => {
    const metVlag = IN_DE_BROWSER.flatMap(([naam, deel]) => jsIn(join(pakket(naam), deel))).filter(
      (pad) => V_VLAG.test(readFileSync(pad, 'utf8')),
    );
    // Een nieuw bestand hier: draait het op elke browser uit .browserslistrc?
    // Zo niet, dan krijgt het ook een vervanger.
    expect(metVlag.filter((pad) => !geenEmoji.EMOJI_UTILS.test(pad))).toEqual([]);
  });

  it('de vervanger exporteert wat het origineel exporteert, en vindt nooit een emoji', async () => {
    const namen = [
      ...readFileSync(origineel, 'utf8').matchAll(/^export (?:function|const|let|class) (\w+)/gm),
    ].map((m) => m[1]);
    expect(namen).toContain('extractLeadingEmoji');
    const vervanger = await import(pathToFileURL(geenEmoji.VERVANGER).href);
    expect(Object.keys(vervanger).sort()).toEqual(namen.sort());
    for (const label of ['3. Acties', '#1 Bovenaan', '📄 Les', 'Acties', ''])
      expect(vervanger.extractLeadingEmoji(label)).toEqual({ emoji: null, rest: label });
    // De browsers krijgen de vervanger zoals hij is: zelf ook geen v-vlag.
    expect(readFileSync(geenEmoji.VERVANGER, 'utf8')).not.toMatch(V_VLAG);
  });

  it('elke site krijgt de plugin', () => {
    const config = createConfig({ siteId: 'play', title: 'x' }) as { plugins: unknown[] };
    expect(config.plugins).toContain(geenEmoji);
  });

  it('Rspack zet de vervanger op de plek van emojiUtils.js', async () => {
    // Zoals de build: de bundler van @docusaurus/faster, en de plugin zoals
    // Docusaurus hem aanroept. theme-common importeert het bestand met een
    // relatief pad zonder extensie (export … from './utils/emojiUtils'); de
    // proef doet dat na met een kopie, want het patroon moet het opgeloste
    // pad herkennen en niet de aanvraag.
    const { rspack } = vanSite('@docusaurus/faster');
    const bouw = async (plugins: unknown[]) => {
      const map = mkdtempSync(join(tmpdir(), 'geen-emoji-'));
      try {
        const lib = join(map, 'node_modules/@docusaurus/theme-common/lib');
        mkdirSync(join(lib, 'utils'), { recursive: true });
        copyFileSync(origineel, join(lib, 'utils/emojiUtils.js'));
        writeFileSync(
          join(lib, 'internal.js'),
          "export { extractLeadingEmoji } from './utils/emojiUtils';\n",
        );
        writeFileSync(
          join(map, 'proef.js'),
          "import { extractLeadingEmoji } from '@docusaurus/theme-common/lib/internal.js';\n" +
            "globalThis.__proef = extractLeadingEmoji('3. Acties');\n",
        );
        const compiler = rspack({
          context: map,
          entry: './proef.js',
          mode: 'production',
          target: 'web',
          devtool: false,
          output: { path: join(map, 'uit'), filename: 'uit.js' },
          optimization: { minimize: false },
          plugins,
        });
        await new Promise<void>((klaar, fout) =>
          // biome-ignore lint/suspicious/noExplicitAny: Stats van rspack
          compiler.run((err: Error | null, stats: any) => {
            compiler.close(() => {});
            if (err) fout(err);
            else if (stats?.hasErrors()) fout(new Error(stats.toString()));
            else klaar();
          }),
        );
        return readFileSync(join(map, 'uit', 'uit.js'), 'utf8');
      } finally {
        rmSync(map, { recursive: true, force: true });
      }
    };

    const zonder = await bouw([]);
    expect(zonder).toContain('RGI_Emoji');

    const { plugins } = geenEmoji().configureWebpack({}, false, {
      currentBundler: { name: 'rspack', instance: rspack },
    });
    const met = await bouw(plugins);
    expect(met).not.toContain('RGI_Emoji');
    expect(met).not.toContain('Intl.Segmenter');
    expect(met).toContain('emoji: null');
  }, 60_000);
});
