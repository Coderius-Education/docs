import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SOORTEN } from '@coderius/python-runner/foutuitleg';
import { siteDir } from '@coderius/shared/sites';
import { describe, expect, it } from 'vitest';
import { FOUT_UITLEG, HULP_VAN_PYTHON } from './foutuitleg';

// Bij een fout zet het veld een melding boven het veld, met links naar de
// pagina Er gaat iets mis van de python-cursus: algoritmes heeft geen eigen
// pagina. Die links staan niet in de HTML van de build (de melding is er pas
// bij een fout), dus de job cross-links ziet ze niet. Of elke kop op die
// pagina bestaat, eist foutuitleg.test.ts van de python-cursus, over dezelfde
// lijst.
describe('de uitleg waar de melding naar linkt', () => {
  it('het adres komt uit de registry en wijst naar de python-cursus', () => {
    expect(HULP_VAN_PYTHON).toMatch(/^https:\/\/[a-z.]+\/python\/hulp$/);
  });

  it('de pagina bestaat in de python-cursus', () => {
    expect(existsSync(join(process.cwd(), siteDir('python'), 'src/pages/hulp.mdx'))).toBe(true);
  });

  it('elke soort uit de lijst van python linkt naar zijn kop op die pagina', () => {
    for (const soort of SOORTEN)
      expect(FOUT_UITLEG.soorten[soort]).toBe(`${HULP_VAN_PYTHON}#${soort.toLowerCase()}`);
    expect(FOUT_UITLEG.lezen.to).toBe(`${HULP_VAN_PYTHON}#hoe-los-je-zelf-een-fout-op`);
    expect(FOUT_UITLEG.anders.to).toBe(`${HULP_VAN_PYTHON}#foutmeldingen`);
  });
});
