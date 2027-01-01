import { readFileSync, readdirSync } from 'node:fs';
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

const EDITOR = readFileSync(
  fileURLToPath(
    new URL(
      '../../../../../packages/editor/src/components/ProjectEditor/ProjectEditorImpl.tsx',
      import.meta.url,
    ),
  ),
  'utf8',
);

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

  it.each(Object.entries(BEGIN))(
    '%s: de pagina zegt dat het project in de browser staat en hoe je het bewaart',
    (_id, pad) => {
      // Een CS50-project duurt weken, en een schoolcomputer die bij afmelden
      // wordt leeggemaakt, gooit het project in de browser weg.
      const tekst = lees(pad).replace(/\s+/g, ' ');
      expect(tekst).toContain('Je project staat in de browser van deze computer');
      expect(tekst).toContain('**Downloaden (.zip)**');
      // En hoe hij er op een andere computer mee verder gaat, met de knoppen
      // zoals ze in de editor heten.
      expect(tekst).toContain('**Nieuw project** en dan **Een .zip openen**');
      expect(EDITOR).toContain('label="Nieuw project"');
      expect(EDITOR).toContain('/> Een .zip openen\n');
    },
  );

  it('optie B noemt elke import van de minimax-lessen die tictactoe.py van CS50 niet heeft', () => {
    // De les zei eerst "De imports staan er al", terwijl tictactoe.py van CS50
    // alleen math importeert: result uit bouwsteen 10 gaf NameError op copy.
    const ide = fileURLToPath(
      new URL('../../../ide/static/cs50/tictactoe/tictactoe.py', import.meta.url),
    );
    const vanCs50 = new Set(
      [...readFileSync(ide, 'utf8').matchAll(/^import (\w+)/gm)].map((m) => m[1]),
    );
    const bouwen = join(DOCS, 'minimax', 'bouwen');
    const lessen = new Set<string>();
    for (const naam of readdirSync(bouwen).filter((n) => n.endsWith('.mdx'))) {
      for (const m of readFileSync(join(bouwen, naam), 'utf8').matchAll(/^[ `{]*import (\w+)/gm)) {
        lessen.add(m[1]);
      }
    }
    expect([...lessen].sort()).toEqual(['copy', 'math']);
    const optieB =
      lees(BEGIN['cs50-tictactoe']).split('## Optie B')[1]?.split('## Optie C')[0] ?? '';
    for (const naam of lessen) {
      if (vanCs50.has(naam)) expect(optieB, naam).toContain(`\`import ${naam}\` en de namen`);
      else expect(optieB, naam).toContain(`Zet \`import ${naam}\` bovenaan`);
    }
  });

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

// Wat elke functie van Shopping moet doen, staat in het Nederlands in de les
// (de stappen onder Wat je bij Shopping maakt). De opdracht van CS50 en de
// docstrings in shopping.py zijn Engels. De tabel met de zeventien kolommen
// moet kloppen met de docstring van load_data: elke kolom, in de volgorde van
// het bestand, met het soort getal dat CS50 vraagt.
describe('Shopping: de kolommen in de les zijn die van CS50', () => {
  const shopping = readFileSync(
    fileURLToPath(new URL('../../../ide/static/cs50/shopping/shopping.py', import.meta.url)),
    'utf8',
  );
  const docstring = shopping.split('def load_data')[1]?.split('"""')[1] ?? '';
  const cs50 = [...docstring.matchAll(/^\s+- (\w+), (.+)$/gm)].map(([, kolom, soort]) => ({
    kolom,
    soort,
  }));
  const les = lees(BEGIN['cs50-shopping']);
  // Twee stappen: De zeventien kolommen en Van Month tot het label.
  const tabel = (
    les.split('### De zeventien kolommen')[1]?.split('### Een rij zonder aankoop')[0] ?? ''
  )
    .split('\n')
    .filter((r) => r.startsWith('| `'))
    .map((r) => {
      const [kolommen, wordt] = r.split('|').slice(1, 3);
      return { kolommen: [...kolommen.matchAll(/`(\w+)`/g)].map((m) => m[1]), wordt };
    });

  it('de docstring noemt zeventien kolommen', () => {
    expect(cs50).toHaveLength(17);
  });

  it('elke kolom staat er één keer, in de volgorde van CS50, met het label als laatste', () => {
    const inLes = tabel.flatMap((r) => r.kolommen);
    expect(inLes).toEqual([...cs50.map((k) => k.kolom), 'Revenue']);
  });

  it('elke kolom wordt het soort getal dat CS50 vraagt', () => {
    const wordt = new Map(tabel.flatMap((r) => r.kolommen.map((k) => [k, r.wordt] as const)));
    for (const { kolom, soort } of cs50) {
      const cel = wordt.get(kolom) ?? '';
      if (soort === 'an integer') expect(cel, kolom).toContain('`int`');
      else if (soort === 'a floating point number') expect(cel, kolom).toContain('`float`');
      else if (kolom === 'Month') expect(cel, kolom).toMatch(/0 voor januari.*11 voor december/);
      else if (kolom === 'VisitorType') expect(cel, kolom).toContain('1 bij `Returning_Visitor`');
      else if (kolom === 'Weekend') expect(cel, kolom).toContain('1 bij `TRUE`');
      else throw new Error(`onbekende kolom in de docstring: ${kolom} (${soort})`);
    }
    expect(docstring).toContain('each label\n    is 1 if Revenue is true');
    expect(wordt.get('Revenue')).toContain('het label: 1 bij `TRUE`');
  });

  it('de les noemt de terugkeerwaarden die de docstrings vragen', () => {
    expect(shopping).toContain('Return a tuple (evidence, labels)');
    expect(les).toContain('`return evidence, labels`');
    expect(shopping).toContain('fitted k-nearest neighbor model (k=1)');
    expect(les).toContain('`n_neighbors=1`');
    expect(shopping).toContain('return a tuple (sensitivity, specificity)');
    expect(les).toContain('`return sensitivity, specificity`');
  });
});

// De voorbeelden bij de functies van Shopping zijn uit te rekenen: een rij van
// shopping.csv met de regels van de docstring, en evaluate met de definitie
// van gevoeligheid en specificiteit. Een leerling legt zijn eigen uitvoer
// ernaast, en een verschil van één getal laat hem denken dat zijn code fout is.
describe('Shopping: de voorbeelden in de les kloppen met de data', () => {
  const csv = readFileSync(
    fileURLToPath(new URL('../../../ide/static/cs50/shopping/shopping.csv', import.meta.url)),
    'utf8',
  )
    .split(/\r?\n/)
    .filter((r) => r.length > 0);
  const les = lees(BEGIN['cs50-shopping']);
  const MAANDEN = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  // Zoals Python een getal print: een float altijd met een punt.
  const alsFloat = (w: string) => {
    const n = Number(w);
    return Number.isInteger(n) ? `${n}.0` : String(n);
  };
  const FLOATS = new Set([1, 3, 5, 6, 7, 8, 9]);
  const naarEvidence = (rij: string) => {
    const w = rij.split(',');
    const getallen = w.slice(0, 17).map((v, i) => {
      if (i === 10) return String(MAANDEN.indexOf(v.slice(0, 3)));
      if (i === 15) return v === 'Returning_Visitor' ? '1' : '0';
      if (i === 16) return v === 'TRUE' ? '1' : '0';
      return FLOATS.has(i) ? alsFloat(v) : String(Number.parseInt(v, 10));
    });
    return { evidence: `[${getallen.join(', ')}]`, label: w[17] === 'TRUE' ? '1' : '0' };
  };

  it('het aantal bezoeken klopt', () => {
    expect(les).toContain(`Het bestand heeft\n${csv.length - 1} bezoeken`);
  });

  it('elke voorbeeldrij is de regel uit het bestand, en de lijst eronder rekent hem om', () => {
    const stap =
      les.split('### Een rij zonder aankoop')[1]?.split('### Zo pak je het aan')[0] ?? '';
    const delen = [
      ...stap.matchAll(/Regel (\d+)[\s\S]*?```\n([^\n]+)\n```([\s\S]*?)```\n([^\n]+)\n```/g),
    ];
    expect(delen).toHaveLength(2);
    for (const [, nummer, rij, tussen, lijst] of delen) {
      expect(csv[Number(nummer) - 1], `regel ${nummer}`).toBe(rij);
      const { evidence, label } = naarEvidence(rij);
      expect(lijst, `regel ${nummer}`).toBe(evidence);
      expect(tussen, `regel ${nummer}`).toContain(`in \`labels\` een ${label}`);
    }
  });

  it('het voorbeeld van evaluate klopt met zijn tabel en zijn uitvoer', () => {
    const stap = les.split('### Reken een voorbeeld na')[1]?.split('### Wat main print')[0] ?? '';
    const [, l, v] = /print\(evaluate\(\[([^\]]+)\], \[([^\]]+)\]\)\)/.exec(stap) ?? [];
    const labels = l.split(', ').map(Number);
    const voorspeld = v.split(', ').map(Number);
    const rijen = [...stap.matchAll(/^\| (\d) \| (\d) \| (\d) \|$/gm)];
    expect(rijen.map((r) => Number(r[2]))).toEqual(labels);
    expect(rijen.map((r) => Number(r[3]))).toEqual(voorspeld);
    const goed = (soort: number) =>
      labels.filter((x, i) => x === soort && voorspeld[i] === soort).length /
      labels.filter((x) => x === soort).length;
    expect(stap).toContain(`\`\`\`\n(${goed(1)}, ${goed(0)})\n\`\`\``);
  });

  it('de uitvoer van main telt de 40 procent van de toets', () => {
    const goed = Number(/Correct: (\d+)/.exec(les)?.[1]);
    const fout = Number(/Incorrect: (\d+)/.exec(les)?.[1]);
    expect(goed + fout).toBe(Math.ceil((csv.length - 1) * 0.4));
  });
});
