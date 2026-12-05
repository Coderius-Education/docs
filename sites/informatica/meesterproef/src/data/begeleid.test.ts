import { SITES, SITES_BY_ID } from '@coderius/shared/sites';
import { describe, expect, it } from 'vitest';
import { BEGELEID, NIET_BEGELEID } from './begeleid';

// De pagina Begeleid of op avontuur noemt de cursussen waar een docent bij
// kan helpen. Een nieuwe cursus van informatica hoort daar vanzelf bij: deze
// test valt om tot hij in een groep staat, of met een reden in NIET_BEGELEID.

describe('de cursussen bij een begeleid project', () => {
  const genoemd = BEGELEID.flatMap((g) => g.cursussen);

  it('elke cursus bestaat in de registry en is van informatica', () => {
    const fout = genoemd.filter((id) => SITES_BY_ID[id]?.subject !== 'informatica');
    expect(fout).toEqual([]);
  });

  it('geen cursus staat er twee keer', () => {
    expect(genoemd.length).toBe(new Set(genoemd).size);
  });

  it('elke cursus van informatica staat erbij, of heeft een reden', () => {
    const informatica = SITES.filter((s) => s.subject === 'informatica').map((s) => s.id);
    const vergeten = informatica.filter((id) => !genoemd.includes(id) && !(id in NIET_BEGELEID));
    expect(vergeten).toEqual([]);
    // En een reden hoort bij een cursus die er niet bij staat.
    expect(Object.keys(NIET_BEGELEID).filter((id) => genoemd.includes(id))).toEqual([]);
  });
});
