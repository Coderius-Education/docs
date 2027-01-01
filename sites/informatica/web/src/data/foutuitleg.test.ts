import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FOUT_UITLEG, HULP, SOORTEN } from './foutuitleg';

// Bij een fout zet het oefenveld een melding boven de code, met links naar
// de pagina Er gaat iets mis. Die links staan niet in de HTML van de build
// (de melding is er pas bij een fout), dus de linkcontrole ziet ze niet.
const SITE = join(process.cwd(), 'sites/informatica/web');
const lees = (pad: string) => readFileSync(join(SITE, pad), 'utf8');
const pagina = lees('src/pages/hulp.mdx');

/** De koppen met een vast id op de pagina: id -> tekst van de kop. */
const koppen = new Map(
  [...pagina.matchAll(/^#{2,3} (.+?) \\\{#([a-z0-9-]+)\}$/gm)].map((m) => [m[2], m[1]]),
);

describe('de uitleg waar de melding naar linkt', () => {
  it('de pagina staat op dat adres, en de footer en de eerste les met een veld wijzen ernaar', () => {
    expect(HULP).toBe('/hulp');
    expect(lees('docusaurus.config.ts')).toContain("{ label: 'Er gaat iets mis', to: '/hulp' }");
    expect(lees('docs/js-basics/inline-onclick.mdx')).toContain('(site:web/hulp)');
  });

  it('elke soort heeft op de pagina een kop met een vast id, en die kop is de soort', () => {
    for (const soort of SOORTEN) {
      const adres = FOUT_UITLEG.soorten[soort];
      expect(adres).toBe(`${HULP}#${soort.toLowerCase()}`);
      expect(koppen.get(soort.toLowerCase()), `${soort}: geen kop met dat id`).toBe(soort);
    }
  });

  it('elk adres in de lijst wijst naar een kop die er is', () => {
    const adressen = [
      ...Object.values(FOUT_UITLEG.soorten),
      FOUT_UITLEG.lezen.to,
      FOUT_UITLEG.anders.to,
    ];
    for (const adres of adressen) {
      const [pad, anker] = adres.split('#');
      expect(pad).toBe(HULP);
      expect(koppen.has(anker), `${adres}: geen kop met dat id`).toBe(true);
    }
  });

  // Komt er een soort fout bij op de pagina, dan hoort hij ook in de lijst:
  // anders linkt de melding voor die soort naar de algemene lijst.
  it('elke soort fout met een kop op de pagina staat in de lijst', () => {
    const opPagina = [...koppen.values()].filter((kop) => /^[A-Z]\w+Error$/.test(kop));
    expect(opPagina.length).toBeGreaterThanOrEqual(3);
    expect(opPagina.sort()).toEqual([...SOORTEN].sort());
  });

  it('het oefenveld krijgt de lijst mee', () => {
    expect(lees('src/components/CodeEditor/CodeEditor.tsx')).toContain(
      '<FoutMelding fout={fout} uitleg={FOUT_UITLEG}',
    );
  });
});
