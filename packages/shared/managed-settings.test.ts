import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { alleSiteMappen } from './sites';

// De instellingen die docs-management per site bewaart (site-settings.json):
// titel, kleuren, letters en de docs-opties. Elke site leest ze bij het bouwen.
// Ging er hier iets mis, dan zag geen test het, en stond het op de site.

const require = createRequire(import.meta.url);
const { applySettings, deepMerge, deriveShades, loadSettings, renderCss, validate } =
  require('./config/managed-settings.js');

const leeg = { version: 1, site: {}, themeConfig: {}, tokens: {}, docs: {} };

describe('applySettings', () => {
  const config = {
    title: 'Oud',
    themeConfig: { navbar: { title: 'Oud', hideOnScroll: true }, image: 'oud.png' },
    presets: [
      ['classic', { docs: { path: 'docs', breadcrumbs: true }, theme: { customCss: 'eigen.css' } }],
      ['iets-anders', { docs: {} }],
    ],
  };
  const uit = applySettings(
    config,
    {
      ...leeg,
      site: { title: 'Nieuw', keywords: ['python', 'les'], image: 'nieuw.png' },
      themeConfig: { navbar: { title: 'Nieuw' } },
      docs: { breadcrumbs: false },
    },
    '/site',
  );

  it('zet de titel en de trefwoorden, en laat de rest van de config staan', () => {
    expect(uit.title).toBe('Nieuw');
    expect(uit.keywords).toBe('python, les');
    expect(uit.themeConfig).toEqual({
      navbar: { title: 'Nieuw', hideOnScroll: true },
      image: 'nieuw.png',
    });
  });

  it('geeft de docs-opties aan de classic-preset, en alleen daaraan', () => {
    expect(uit.presets[0][1].docs).toEqual({ path: 'docs', breadcrumbs: false });
    expect(uit.presets[1]).toEqual(['iets-anders', { docs: {} }]);
  });

  it('laat een site zonder docs zonder docs', () => {
    const zonder = { ...config, presets: [['classic', { docs: false }]] };
    expect(applySettings(zonder, leeg, '/site').presets[0][1].docs).toBe(false);
  });

  it('zet de CSS met de kleuren achteraan, één keer', () => {
    const css = ['eigen.css', join('/site', 'src/css/managed-theme.css')];
    expect(uit.presets[0][1].theme.customCss).toEqual(css);
    expect(applySettings(uit, leeg, '/site').presets[0][1].theme.customCss).toEqual(css);
  });

  it('verandert de config die erin gaat niet', () => {
    expect(config.title).toBe('Oud');
    expect(config.themeConfig.navbar.title).toBe('Oud');
  });
});

describe('de kleuren', () => {
  it('rekent de tinten van de hoofdkleur uit, ook van een korte kleurcode', () => {
    expect(deriveShades({ '--ifm-color-primary': '#408020' })).toEqual({
      '--ifm-color-primary': '#408020',
      '--ifm-color-primary-dark': '#3a731d',
      '--ifm-color-primary-darker': '#366d1b',
      '--ifm-color-primary-darkest': '#2d5a16',
      '--ifm-color-primary-light': '#468d23',
      '--ifm-color-primary-lighter': '#4a9325',
      '--ifm-color-primary-lightest': '#53a62a',
    });
    expect(deriveShades({ '--ifm-color-primary': '#fff' })['--ifm-color-primary-light']).toBe(
      '#ffffff',
    );
  });

  it('een tint die de docent zelf koos, blijft staan', () => {
    const eigen = { '--ifm-color-primary': '#408020', '--ifm-color-primary-dark': '#000000' };
    expect(deriveShades(eigen)['--ifm-color-primary-dark']).toBe('#000000');
  });

  it('licht en donker krijgen elk hun eigen blok', () => {
    const css = renderCss({
      light: { '--ifm-font-size-base': '18px' },
      dark: { '--ifm-background-color': '#111111' },
    });
    expect(css).toContain(':root {\n  --ifm-font-size-base: 18px;\n}');
    expect(css).toContain('[data-theme="dark"] {\n  --ifm-background-color: #111111;\n}');
  });

  it.each([
    ['een onbekende naam', { '--iets': 'red' }],
    ['een maat zonder eenheid', { '--ifm-font-size-base': '18' }],
    ['CSS achter de waarde', { '--ifm-background-color': '#111; } body { display: none' }],
    ['een adres in de letter', { '--ifm-font-family-base': 'url(https://x.nl)' }],
  ])('weigert %s', (_naam, light) => {
    expect(() => renderCss({ light })).toThrow(/Invalid token/);
  });
});

describe('validate', () => {
  it.each([
    ['een andere versie', { ...leeg, version: 2 }],
    ['een onbekende groep', { ...leeg, plugins: {} }],
    ['een groep die geen object is', { ...leeg, docs: [] }],
    ['een onbekende eigenschap van de site', { ...leeg, site: { url: 'https://x.nl' } }],
    [
      'een sleutel die het prototype raakt',
      JSON.parse(
        '{"version":1,"site":{},"themeConfig":{"a":[{"__proto__":{"x":1}}]},"tokens":{},"docs":{}}',
      ),
    ],
  ])('weigert %s', (_naam, instellingen) => {
    expect(() => validate(instellingen)).toThrow();
  });

  it('deepMerge weigert zo een sleutel ook', () => {
    expect(() => deepMerge({}, JSON.parse('{"a":{"constructor":{}}}'))).toThrow(/Unsafe/);
  });

  it('de instellingen van elke site zijn geldig', () => {
    const root = join(__dirname, '../..');
    const paden = alleSiteMappen()
      .map(({ dir }: { dir: string }) => join(root, dir, 'site-settings.json'))
      .filter((pad: string) => existsSync(pad));
    expect(paden.length).toBeGreaterThan(10);
    for (const pad of paden)
      expect(() => validate(JSON.parse(readFileSync(pad, 'utf8'))), pad).not.toThrow();
  });
});

describe('loadSettings', () => {
  it('geeft niets zonder bestand, en schrijft anders de CSS naast de site', () => {
    const site = mkdtempSync(join(tmpdir(), 'site-'));
    try {
      expect(loadSettings(site)).toBeNull();
      const tokens = { light: { '--ifm-background-color': '#eeeeee' } };
      writeFileSync(join(site, 'site-settings.json'), JSON.stringify({ ...leeg, tokens }));
      expect(loadSettings(site).tokens).toEqual(tokens);
      const css = readFileSync(join(site, 'src/css/managed-theme.css'), 'utf8');
      expect(css).toContain('--ifm-background-color: #eeeeee;');
    } finally {
      rmSync(site, { recursive: true, force: true });
    }
  });
});
