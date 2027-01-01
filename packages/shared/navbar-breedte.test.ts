// Past de menubalk van elke cursus, op een laptop (1280 pixels) en op een
// iPad liggend (1024)?
//
// Past hij niet, dan zet de browser een naam met een spatie op twee regels en
// valt de naam van de cursus weg. Bij play was dat zo tot en met 1366 pixels:
// negen losse items, drie ervan op twee regels, en van "Play" bleef niets
// over. Op 1024 had python het ook, en vijf andere cursussen. Geen andere test
// ziet dat: de site bouwt, en elke link werkt.
//
// De maten zijn in Chromium gemeten (januari 2027), met de schuifbalk van
// Windows van 15 pixels. Naast de browser gelegd was de som bij geen cursus
// meer dan vier pixels te ruim. Past een cursus niet meer: zet de naslag samen
// onder een item Hulp (type 'dropdown'), zoals play en robotica.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteMappenOpSchijf } from '@coderius/shared/voorkennis';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { tabBreedte, titelBreedte } = require('./plugins/tekstbreedte');

type Item = { label: string; type?: string; to?: string; href?: string };

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** Het smalste met een menubalk, de iPad, het eerste zonder krappe opmaak, de laptop. */
const SCHERMEN = [997, 1024, 1200, 1280];
const SCHUIFBALK = 15;
/** De ruimte links en rechts in de balk, samen. */
const RAND = 32;
/** Het logo (32), de ruimte ernaast (8) en die achter de titel (16). */
const LOGO = 56;
const KLEURSTAND = 32;
/** Het driehoekje van een item dat openklapt. */
const DRIEHOEK = 17;
/** Het pijltje achter een link naar een andere site. */
const PIJLTJE = 18;
/** Het zoekveld van de zoekplugin; alleen onderzoek heeft er een. */
const ZOEKVELD = 211;
/** Wat er minstens over moet zijn: de som zit er een paar pixels naast. */
const SPELING = 8;

/** De tabellen gaan over een tabblad van 14 en een titel van 18 pixels. */
const naam = (tekst: string, letter: number) =>
  ((tabBreedte(tekst) - tabBreedte('')) * letter) / 14;
const titel = (tekst: string) => (titelBreedte(tekst) * 16) / 18;

type Maat = { naast: number; letter: number };

/** De krappe opmaak voor een iPad, zoals hij in css/custom.css staat. */
function krap(): Maat & { van: number; tot: number } {
  const css = readFileSync(join(ROOT, 'packages/shared/css/custom.css'), 'utf8');
  const m =
    /min-width: (\d+)px\) and \(max-width: (\d+)px\) \{\s*:root[^{]*\{\s*--ifm-navbar-item-padding-horizontal: ([\d.]+)rem;\s*\}\s*\.navbar__item \{\s*font-size: ([\d.]+)rem;/.exec(
      css,
    );
  if (!m) throw new Error('De krappe opmaak van de menubalk staat niet meer in css/custom.css');
  const [van, tot, naast, letter] = m.slice(1).map(Number);
  return { van, tot, naast: 2 * 16 * naast, letter: 16 * letter };
}

/** De ruimte naast een item en de grootte van de letters op dit scherm. */
function maatOp(scherm: number): Maat {
  const smal = krap();
  if (smal.van <= scherm && scherm <= smal.tot) return smal;
  return { naast: 2 * 16 * 0.75, letter: 16 };
}

/** Hoeveel pixels er tussen de items links en rechts overblijven. */
function vrij(navbar: { title: string; items: Item[] }, scherm: number): number {
  const { naast, letter } = maatOp(scherm);
  const items = navbar.items.reduce((som, item) => {
    const buiten = /^https?:/.test(item.href ?? '');
    return (
      som +
      naast +
      naam(item.label, letter) +
      (item.type === 'dropdown' ? DRIEHOEK : 0) +
      (buiten ? PIJLTJE : 0)
    );
  }, 0);
  return scherm - SCHUIFBALK - RAND - LOGO - titel(navbar.title) - KLEURSTAND - items;
}

const cursussen = siteMappenOpSchijf(ROOT).filter(({ map }: { map: string }) =>
  existsSync(join(map, 'docusaurus.config.ts')),
);

describe('de menubalk past op één regel', () => {
  it('vindt de cursussen', () => expect(cursussen.length).toBeGreaterThan(14));

  it.each(cursussen)('$id', async ({ map }: { map: string }) => {
    const { default: config } = await import(/* @vite-ignore */ join(map, 'docusaurus.config.ts'));
    const zoekveld = JSON.stringify(config.themes ?? []).includes('search-local') ? ZOEKVELD : 0;
    const { navbar } = config.themeConfig;
    const over = SCHERMEN.map((s) => [s, Math.round(vrij(navbar, s) - zoekveld)]);
    expect(
      over.filter(([, pixels]) => pixels < SPELING),
      'scherm en wat er overblijft, in pixels',
    ).toEqual([]);
  });

  it('een cursus zet geen eigen ruimte in de menubalk', () => {
    // Die telt deze test niet mee.
    const eigen = cursussen.filter(({ map }: { map: string }) => {
      const pad = join(map, 'src/css/custom.css');
      return existsSync(pad) && readFileSync(pad, 'utf8').includes('--ifm-navbar-item-padding');
    });
    expect(eigen).toEqual([]);
  });
});
