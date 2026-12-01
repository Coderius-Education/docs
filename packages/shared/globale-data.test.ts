import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  aggregateGlobalData,
  mergeGlobalData,
} = require('@docusaurus/core/lib/server/plugins/pluginsUtils');
const begrippenPlugin = require('./plugins/begrippen.js');
const werkvormenPlugin = require('./plugins/werkvormen.js');

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

// Docusaurus voert allContentLoaded van elke plugin tegelijk uit, en zet de
// globale data van een plugin in globalData.json op het moment dat hij klaar
// is. Met twee plugins die daar iets melden (linux: begrippen en werkvormen)
// wisselde de volgorde van de sleutels per build. Dat bestand zit in main.js,
// de naam van main.js staat in elke pagina: twee builds van dezelfde bron
// verschilden in elk html-bestand. CI mat de schermen van linux daardoor
// telkens opnieuw (build-hash.js), en een leerling haalde bij elke deploy
// alle scripts opnieuw op.
//
// Wat een plugin in contentLoaded meldt, komt wel in een vaste volgorde: die
// van de plugins. Een plugin die in allContentLoaded data meldt, meldt daarom
// in contentLoaded een lege plek.

type Plugin = {
  name: string;
  contentLoaded?: (args: { actions: Record<string, (...a: unknown[]) => void> }) => void;
};

/** De sleutels van globalData.json als de plugins in deze volgorde klaar zijn. */
function sleutels(plugins: Plugin[], klaar: string[]): string[] {
  const geladen = plugins.map((plugin) => {
    let globalData: unknown;
    plugin.contentLoaded?.({
      actions: {
        setGlobalData: (data) => {
          globalData = data;
        },
        addRoute: () => {},
        createData: () => {},
      },
    });
    return { name: plugin.name, options: { id: 'default' }, globalData };
  });
  // Zoals executeAllPluginsAllContentLoaded: een sleutel per plugin, in de
  // volgorde waarin ze klaar zijn.
  const laat: Record<string, Record<string, unknown>> = {};
  for (const naam of klaar) laat[naam] = { default: { van: naam } };
  return Object.keys(mergeGlobalData(aggregateGlobalData(geladen), laat));
}

const DOCS = {
  name: 'docusaurus-plugin-content-docs',
  contentLoaded: ({ actions }: Parameters<NonNullable<Plugin['contentLoaded']>>[0]) =>
    actions.setGlobalData({ versions: [] }),
};

describe('de volgorde van globalData.json hangt niet af van welke plugin het eerst klaar is', () => {
  const begrippen = begrippenPlugin({ siteDir: join(ROOT, 'sites/informatica/linux') }) as Plugin;
  const werkvormen = werkvormenPlugin({ siteDir: ROOT }) as Plugin;
  const plugins = [DOCS, begrippen, werkvormen];

  it('begrippen en werkvormen: in beide volgordes dezelfde sleutels', () => {
    const een = sleutels(plugins, [begrippen.name, werkvormen.name]);
    const twee = sleutels(plugins, [werkvormen.name, begrippen.name]);
    expect(een).toEqual([DOCS.name, begrippen.name, werkvormen.name]);
    expect(twee).toEqual(een);
  });

  it('de lege plek verandert de data niet', () => {
    const geladen = [{ name: werkvormen.name, options: { id: 'default' }, globalData: {} }];
    const data = { lessen: { les: { titel: 'Les' } } };
    expect(
      mergeGlobalData(aggregateGlobalData(geladen), { [werkvormen.name]: { default: data } }),
    ).toEqual({ [werkvormen.name]: { default: data } });
  });

  // Dit is het gedrag van Docusaurus waar de reparatie op leunt. Valt deze
  // test om na een upgrade, dan sorteert Docusaurus zelf en kan de lege plek
  // weg.
  it('zonder de lege plek volgt de volgorde wie het eerst klaar is', () => {
    const kaal = [DOCS, { name: 'a' }, { name: 'b' }];
    expect(sleutels(kaal, ['a', 'b'])).toEqual([DOCS.name, 'a', 'b']);
    expect(sleutels(kaal, ['b', 'a'])).toEqual([DOCS.name, 'b', 'a']);
  });

  it('elke plugin die in allContentLoaded globale data zet, legt zijn plek vast', () => {
    const bestanden = execFileSync(
      'git',
      ['grep', '-l', 'setGlobalData', '--', 'packages', 'sites', ':!*.test.ts', ':!*.test.tsx'],
      { cwd: ROOT, encoding: 'utf8' },
    )
      .split('\n')
      .filter(Boolean);
    expect(bestanden).toContain('packages/shared/plugins/begrippen.js');
    expect(bestanden).toContain('packages/shared/plugins/werkvormen.js');
    for (const pad of bestanden) {
      const bron = readFileSync(join(ROOT, pad), 'utf8');
      if (!/allContentLoaded\s*\(/.test(bron)) continue;
      expect(bron, pad).toMatch(
        /(?<![A-Za-z])contentLoaded\(\{ actions \}\) \{\s+actions\.setGlobalData\(\{\}\);/,
      );
    }
  });
});
