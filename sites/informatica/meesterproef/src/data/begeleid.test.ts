import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SITES, SITES_BY_ID, siteDir } from '@coderius/shared/sites';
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

  // Play, Linux en Capture The Flag stonden eerst bij begeleid. Een pagina
  // die er nog een als voorbeeld noemt, belooft hulp die er niet is.
  it('geen pagina noemt een cursus die geen optie is', () => {
    const repo = join(__dirname, '../../../../..');
    const hier = join(repo, siteDir('meesterproef'));
    const teksten = [
      ...readdirSync(join(hier, 'docs')).map((f) => join(hier, 'docs', f)),
      join(hier, 'src/components/Kaarten/index.tsx'),
      join(hier, 'src/content/homepage.mdx'),
      join(hier, 'src/pages/docenten.mdx'),
    ];
    const weg = Object.keys(NIET_BEGELEID)
      .filter((id) => id !== 'meesterproef')
      .map((id) => SITES_BY_ID[id].label);
    const genoemdIn = teksten.flatMap((pad) => {
      const tekst = readFileSync(pad, 'utf8');
      return weg.filter((label) => tekst.includes(label)).map((label) => `${label} in ${pad}`);
    });
    expect(genoemdIn).toEqual([]);
  });

  // De basis van de beoordeling staat vast voor vier cursussen (de
  // opdrachtgever, december 2026). Verandert hij, dan hier en op de pagina.
  // Een niveau dat een cursus niet (meer) heeft, is een link naar niets.
  it('Beoordeling noemt de afgesproken niveaus, en elk niveau bestaat', () => {
    const repo = join(__dirname, '../../../../..');
    const pagina = readFileSync(
      join(repo, siteDir('meesterproef'), 'docs/05-beoordeling.mdx'),
      'utf8',
    );
    const gelinkt = [...pagina.matchAll(/\(site:([a-z]+)\/leerdoelen\/niveau-(\d)\)/g)].map(
      (m) => `${m[1]} ${m[2]}`,
    );
    expect(gelinkt).toEqual([
      'fullstack 2',
      'fullstack 3',
      'godot 4',
      'robotica 4',
      'algorithms 1',
    ]);
    // Geen andere link naar leerdoelen: voor de rest neemt de leerling contact op.
    expect(pagina.match(/\/leerdoelen/g)?.length).toBe(gelinkt.length);
    for (const link of gelinkt) {
      const [cursus, niveau] = link.split(' ');
      expect(genoemd, `${cursus} staat bij begeleid`).toContain(cursus);
      const leerdoelen = JSON.parse(
        readFileSync(join(repo, siteDir(cursus), 'src/leerdoelen.json'), 'utf8'),
      );
      expect(leerdoelen.niveaus, link).toContain(niveau);
    }
  });
});
