import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Met les-tabbladen is elke ##-sectie van een pagina een scherm (december
// 2026; zie de root-CLAUDE.md, Les-tabbladen). De lessen zijn kort: een
// pagina die in haar geheel op één scherm past, heeft geen tabbladen
// (`lesTabs: { eenScherm: true }`), net als in de editor-cursus. Deze test
// leest elke pagina zoals de build hem in schermen verdeelt.

const require = createRequire(import.meta.url);
const GEDEELD = '../../../../../packages/shared/plugins';
const { schermenVan } = require(`${GEDEELD}/les-schermen.js`);
const { mdxParser } = require(`${GEDEELD}/werkvormen.js`);

type Blok = { soort: string; tekst: string };
type Scherm = { tab: string; naam: string; blokken: Blok[] };

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const DOCS = join(SITE, 'docs');
const bestanden = (map: string): string[] =>
  readdirSync(map, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory()
      ? bestanden(join(map, f.name))
      : /\.mdx?$/.test(f.name)
        ? [join(map, f.name)]
        : [],
  );
const paginas = bestanden(DOCS).map((pad) => ({
  naam: relative(DOCS, pad),
  bron: readFileSync(pad, 'utf8'),
}));
const parse = await mdxParser();
const schermen = (bron: string): Scherm[] =>
  /^les_tabs: false$/m.test(bron)
    ? []
    : schermenVan(bron, parse, { velden: ['WokwiSimulator'], eenScherm: true, stapNaam: true });
const isTeZien = (b: Blok) => b.soort !== 'tekst' && b.soort !== 'antwoord';

describe('de schermen van embedded', () => {
  it('de cursus kiest voor één scherm waar een pagina past', () => {
    expect(readFileSync(join(SITE, 'docusaurus.config.ts'), 'utf8')).toMatch(
      /lesTabs: \{ eenScherm: true, stapNaam: true \}/,
    );
  });

  it('naslag heeft geen tabbladen: Er gaat iets mis en Voor de docent', () => {
    // Daar zoek je met Ctrl+F, en dat vindt geen tekst in een tabblad dat
    // dicht staat.
    const naslag = paginas.filter((p) => /^(er-gaat-iets-mis|voor-de-docent)\//.test(p.naam));
    expect(naslag.length).toBe(9);
    for (const p of naslag) expect(p.bron, p.naam).toMatch(/^les_tabs: false$/m);
  });

  it('"hieronder" en "hierboven" wijzen naar iets in hetzelfde scherm', () => {
    const fout: string[] = [];
    for (const p of paginas) {
      for (const s of schermen(p.bron)) {
        s.blokken.forEach((b, i) => {
          if (b.soort !== 'tekst') return;
          if (
            /\b(hieronder|onderstaande?)\b/i.test(b.tekst) &&
            !s.blokken.slice(i + 1).some(isTeZien)
          )
            fout.push(`${p.naam} | ${s.naam}: ${b.tekst.slice(0, 80)}`);
          if (
            /\b(hierboven|bovenstaande?)\b/i.test(b.tekst) &&
            !s.blokken.slice(0, i).some(isTeZien)
          )
            fout.push(`${p.naam} | ${s.naam}: ${b.tekst.slice(0, 80)}`);
        });
      }
    }
    expect(fout).toEqual([]);
  });

  it('elk scherm heeft een eigen naam, en geen stap heet De basis', () => {
    const fout: string[] = [];
    for (const p of paginas) {
      const namen = schermen(p.bron).map((s) => s.naam);
      const dubbel = namen.filter((n, i) => namen.indexOf(n) !== i);
      if (dubbel.length) fout.push(`${p.naam}: ${dubbel.join(', ')}`);
      for (const n of namen) if (/De basis$/.test(n)) fout.push(`${p.naam}: ${n}`);
    }
    expect(fout).toEqual([]);
  });

  it('alternatieven zijn geen tabbladen: de andere manieren staan in een uitklapblok', () => {
    // Uploaden had Manier 1, 2 en 3 als tabbladen, en de knop Volgende liet
    // een leerling met een ST-Link langs twee manieren lopen die niet de
    // zijne zijn (schrijfgids §2).
    const fout = paginas.filter((p) => /^## Manier \d/m.test(p.bron)).map((p) => p.naam);
    expect(fout).toEqual([]);
  });
});
