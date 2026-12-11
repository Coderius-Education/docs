import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { laadPakketten } from '../../../../../packages/editor/src/runners/python/pakketten';
import { CS50_TEMPLATES } from '../../../ide/src/cs50/templates';
import leerdoelen from '../leerdoelen.json';

// Shopping, Tic-Tac-Toe en PageRank van CS50 AI staan als startproject in de
// Online Editor (sites/informatica/ide/src/cs50/). De lessen zeiden eerst
// alleen "op je eigen computer": een leerling op een Chromebook wist niet dat
// het ook zonder installatie kon. Elke pagina waar je met zo'n project begint,
// linkt nu naar de editor en noemt de kaart zoals hij in de editor heet.

const DOCS = fileURLToPath(new URL('../../docs', import.meta.url));
const lees = (pad: string) => readFileSync(join(DOCS, pad), 'utf8');

const BEGIN: Record<string, string> = {
  'cs50-shopping': 'ml-afstand/04-klaar-voor-shopping/07-aan-de-slag-met-shopping.mdx',
  'cs50-pagerank': 'ml-kans/03-op-weg-naar-pagerank/09-aan-de-slag-met-pagerank.mdx',
  'cs50-tictactoe': 'minimax/bouwen/15-zelf-draaien.mdx',
};

describe('de lessen wijzen naar de CS50-projecten in de Online Editor', () => {
  it('elk startproject heeft een pagina waar je ermee begint', () => {
    expect(CS50_TEMPLATES.map((t) => t.id).sort()).toEqual(Object.keys(BEGIN).sort());
  });

  it.each(CS50_TEMPLATES.map((t) => [t.id, t.name] as const))(
    '%s: de pagina linkt naar de editor en noemt de kaart "%s"',
    (id, naam) => {
      const tekst = lees(BEGIN[id]).replace(/\s+/g, ' ');
      expect(tekst).toContain('[Online Editor](site:ide/)');
      expect(tekst).toContain(`de kaart ${naam}`);
      expect(tekst).toContain('**Nieuw project**');
    },
  );

  it('de routepagina en de leerdoelen noemen de editor bij dezelfde drie projecten', () => {
    const route = lees('machine-learning.md').replace(/\s+/g, ' ');
    expect(route).toContain(
      'Shopping, Tic-Tac-Toe en PageRank maak je in de [Online Editor](site:ide/)',
    );
    expect(leerdoelen.projecten.inleiding).toContain(
      'Shopping, Tic-Tac-Toe en PageRank kunnen in de Online Editor',
    );
    expect(route).not.toMatch(/je maakt ze op je eigen computer/);
  });

  it('de les over scikit-learn zegt niet meer dat het alleen op je eigen computer kan', () => {
    const tekst = lees('ml-afstand/04-klaar-voor-shopping/04-de-voorspeller-uit-scikit-learn.mdx');
    expect(tekst).not.toMatch(/scikit-learn draait op je eigen computer, niet in deze browser/);
    expect(tekst.replace(/\s+/g, ' ')).toContain('wel in de [Online Editor](site:ide/)');
  });

  it('de melding van de editor bij Er gaat iets mis is de melding die de editor geeft', async () => {
    const meldingen: string[] = [];
    const nep = {
      loadPackage: async () => {},
      runPython: () => {
        throw new Error("No module named 'sklearn'");
      },
    };
    await laadPakketten(nep, ['sklearn'], (t) => meldingen.push(t));
    const lesmelding = /```\n(scikit-learn kon niet geladen worden[^\n]*)\n```/.exec(
      lees(BEGIN['cs50-shopping']),
    )?.[1];
    expect(lesmelding).toBeDefined();
    expect(meldingen.at(-1)).toContain(lesmelding);
  });
});
