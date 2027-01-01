// Past de menubalk van elke cursus op een laptop van 1280 pixels?
//
// Past hij niet, dan zet de browser een naam met een spatie op twee regels en
// valt de naam van de cursus weg. Bij play was dat zo tot en met 1366 pixels:
// negen losse items, drie ervan op twee regels, en van "Play" bleef niets
// over. Geen andere test ziet dat: de site bouwt, en elke link werkt.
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

const SCHERM = 1280;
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
const naam = (tekst: string) => ((tabBreedte(tekst) - tabBreedte('')) * 16) / 14;
const titel = (tekst: string) => (titelBreedte(tekst) * 16) / 18;

/** De ruimte naast een item, met de eigen waarde van de cursus op dit scherm. */
function ruimteNaast(map: string): number {
  const pad = join(map, 'src/css/custom.css');
  const css = existsSync(pad) ? readFileSync(pad, 'utf8') : '';
  const regel =
    /min-width:\s*(\d+)px\)\s*and\s*\(max-width:\s*(\d+)px\)\s*\{[^{}]*\{[^{}]*--ifm-navbar-item-padding-horizontal:\s*([\d.]+)rem/g;
  for (const [, van, tot, rem] of css.matchAll(regel)) {
    if (Number(van) <= SCHERM && SCHERM <= Number(tot)) return 2 * 16 * Number(rem);
  }
  return 2 * 16 * 0.75;
}

/** Hoeveel pixels er tussen de items links en rechts overblijven. */
function vrij(navbar: { title: string; items: Item[] }, naast: number): number {
  const items = navbar.items.reduce((som, item) => {
    const buiten = /^https?:/.test(item.href ?? '');
    return (
      som +
      naast +
      naam(item.label) +
      (item.type === 'dropdown' ? DRIEHOEK : 0) +
      (buiten ? PIJLTJE : 0)
    );
  }, 0);
  return SCHERM - SCHUIFBALK - RAND - LOGO - titel(navbar.title) - KLEURSTAND - items;
}

const cursussen = siteMappenOpSchijf(ROOT).filter(({ map }: { map: string }) =>
  existsSync(join(map, 'docusaurus.config.ts')),
);

describe('de menubalk past op 1280 pixels', () => {
  it('vindt de cursussen', () => expect(cursussen.length).toBeGreaterThan(14));

  it.each(cursussen)('$id', async ({ map }: { map: string }) => {
    const { default: config } = await import(/* @vite-ignore */ join(map, 'docusaurus.config.ts'));
    const zoekveld = JSON.stringify(config.themes ?? []).includes('search-local') ? ZOEKVELD : 0;
    const over = Math.round(vrij(config.themeConfig.navbar, ruimteNaast(map)) - zoekveld);
    expect(over, 'pixels over in de menubalk').toBeGreaterThanOrEqual(SPELING);
  });
});
