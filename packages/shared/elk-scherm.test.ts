import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
  type Opties,
  type Scherm,
  isTeZien,
  leesCursussen,
  tabsVan,
  waar,
} from './testhulp/cursus';

// Met les-tabbladen is elk onderdeel van een les een eigen scherm: een tabblad,
// of een stap daarin. Een zin die naar een andere plek op de pagina wijst ("de
// code hieronder"), klopt dan niet meer vanzelf: bij web vroegen 14 van de 33
// lessen te voorspellen wat code deed die op een ander tabblad stond. Deze
// regels gelden voor elke cursus (schrijfgids §2). Ze stonden in elf kopieën, en
// die keken niet allemaal even goed: de ene las ook lijsten en de andere niet.
// Wat bij één cursus hoort, staat in zijn eigen schermen.test.ts.
//
// Faalt een regel, wijs dan naar wat in hetzelfde scherm staat, of noem het
// andere scherm bij zijn naam ("uit de uitleg", "in de volgende stap").
//
// Wat de test niet ziet: of het ding dat in hetzelfde scherm staat ook is wat de
// zin bedoelt. Lees het dus na.

const require = createRequire(import.meta.url);
const { DOORGAAND } = require('./plugins/les-schermen.js');
const { tabBreedte } = require('./plugins/tekstbreedte.js');

/**
 * Per cursus: hoeveel schermen er minstens zijn (zonder schermen slaagt elke
 * regel op niets), de keuzes van `lesTabs`, en welke pagina's geen tabbladen
 * hebben, met hoeveel dat er minstens zijn.
 *
 * In naslag en een cheatsheet zoek je met Ctrl+F, en dat vindt geen tekst in een
 * tabblad dat dicht staat. Een hand-out print je in zijn geheel, een overzicht of
 * een controlelijst lees je in één keer.
 */
const CURSUSSEN: Record<string, { schermen: number; opties?: Opties; heel?: [RegExp, number] }> = {
  web: { schermen: 250 },
  python: { schermen: 500, heel: [/^projecten\/unplugged\//, 10] },
  play: {
    schermen: 250,
    opties: { stapNaam: true },
    heel: [/^(cheatsheet\.md|veelgemaakte-fouten\.mdx|voor-de-docent\/.*)$/, 8],
  },
  algorithms: { schermen: 800, heel: [/^unplugged\/\d|cheatsheet/, 21] },
  fullstack: {
    schermen: 1200,
    opties: { stapNaam: true, volScherm: true },
    heel: [
      /^(cheatsheet|troubleshooting|unplugged\/.*|(FastAPI|veiligheid|online)\/index|FastAPI\/projectstructuur|.*op-een-rij|veiligheid\/eigen-project|voor-de-docent\/.*)\.mdx?$/,
      19,
    ],
  },
  robotica: {
    schermen: 330,
    opties: { stapNaam: true },
    heel: [/^onderdelen\/er-gaat-iets-mis\.mdx$/, 1],
  },
  embedded: {
    schermen: 90,
    opties: { eenScherm: true, stapNaam: true, volScherm: true },
    heel: [/^(er-gaat-iets-mis|voor-de-docent)\//, 9],
  },
  godot: {
    schermen: 150,
    opties: { stapNaam: true, volScherm: true },
    heel: [/^(godot-versies|meer-leren)\.md$/, 2],
  },
  editor: {
    schermen: 50,
    opties: { eenScherm: true },
    heel: [/(^|\/)(problemen|welke-knop)\.md$/, 11],
  },
  linux: {
    schermen: 150,
    heel: [/^(index|cheatsheet|begrippen|unplugged\/(boom|rechten))\.mdx$/, 5],
  },
  ctf: { schermen: 42 },
  meesterproef: { schermen: 8 },
};

const cursussen = leesCursussen();
const lessen = cursussen.flatMap((c) =>
  [...c.lessen, ...c.delen].map((les) => ({ ...les, cursus: c.id })),
);
/** Een regel per les; een fout begint met de cursus. */
const perLes = (regel: (les: (typeof lessen)[number]) => string[]) =>
  lessen.flatMap((les) => regel(les).map((fout) => `${les.cursus}: ${fout}`));
const perScherm = (regel: (s: Scherm) => string[]) =>
  perLes((les) => les.schermen.flatMap((s) => regel(s)));

// Waar een zin in staat die ergens naar wijst: ook in een lijst ("1. Voer de
// code hieronder uit"). Bij Godot is dat een vijfde van de lestekst.
const LEEST = ['tekst', 'lijst'];

describe('elke cursus met tabbladen', () => {
  it('staat in de tabel hierboven', () => {
    expect(cursussen.map((c) => c.id).sort()).toEqual(Object.keys(CURSUSSEN).sort());
  });

  it.each(cursussen)('$id is in schermen verdeeld, met de keuzes die bij hem horen', (c) => {
    expect(c.schermen.length).toBeGreaterThanOrEqual(CURSUSSEN[c.id].schermen);
    expect(c.opties).toEqual(CURSUSSEN[c.id].opties ?? {});
  });

  it.each(cursussen.filter((c) => CURSUSSEN[c.id]?.heel))(
    '$id heeft geen tabbladen waar je zoekt, print of een overzicht leest',
    (c) => {
      const [patroon, aantal] = CURSUSSEN[c.id].heel ?? [/^$/, 0];
      const heel = c.lessen.filter((les) => patroon.test(les.naam));
      expect(heel.length).toBeGreaterThanOrEqual(aantal);
      const metTabs = heel.filter((les) => !/^les_tabs: false$/m.test(les.bron));
      expect(metTabs.map((les) => les.naam)).toEqual([]);
    },
  );
});

describe('elk scherm van een les staat op zichzelf', () => {
  it('"hieronder" wijst naar iets dat in hetzelfde scherm volgt', () => {
    const fout = perScherm((s) =>
      s.blokken
        .filter((b) => LEEST.includes(b.soort))
        .filter((b) => /\b(hieronder|onderstaande?)\b/i.test(b.tekst))
        .filter((b) => !s.blokken.slice(s.blokken.indexOf(b) + 1).some(isTeZien))
        .map((b) => waar(s, b.tekst)),
    );
    expect(fout).toEqual([]);
  });

  it('"hierboven" wijst naar iets dat in hetzelfde scherm ervoor staat', () => {
    const fout = perScherm((s) =>
      s.blokken
        .filter((b) => LEEST.includes(b.soort))
        .filter((b) => /\b(hierboven|bovenstaande?)\b/i.test(b.tekst))
        .filter((b) => !s.blokken.slice(0, s.blokken.indexOf(b)).some(isTeZien))
        .map((b) => waar(s, b.tekst)),
    );
    expect(fout).toEqual([]);
  });

  it('een scherm begint niet met een zin die op het vorige doorgaat', () => {
    // "Daar is `break` voor.", "Daaronder legt de tekst uit …": op de lange
    // pagina las het goed, in tabbladen is het scherm ervoor dicht. Een scherm
    // noemt zelf waar het over gaat. De lijst staat in plugins/les-schermen.js.
    const fout = perLes((les) =>
      les.schermen.slice(1).flatMap((s) => {
        const eerste = s.blokken[0];
        if (!eerste || !LEEST.includes(eerste.soort)) return [];
        return DOORGAAND.test(eerste.tekst.trim()) ? [waar(s, eerste.tekst)] : [];
      }),
    );
    expect(fout).toEqual([]);
  });

  it('onder een voorspelvraag staat geen code die het antwoord laat zien', () => {
    // In De rekenmachine en Sets van python stond direct onder de vraag het
    // voorbeeld dat het antwoord gaf: wie het scherm overzag, hoefde niet te
    // voorspellen. Wat na de vraag komt, staat in zijn Uitleg of in een
    // volgende stap.
    const fout = perScherm((s) => {
      const vraag = s.blokken.map((b) => Boolean(b.inVraag)).lastIndexOf(true);
      if (vraag < 0) return [];
      const na = s.blokken.slice(vraag + 1);
      const dicht = na.findIndex((b) => b.soort === 'antwoord');
      return (dicht < 0 ? na : na.slice(0, dicht)).some((b) => b.soort === 'code') ? [waar(s)] : [];
    });
    expect(fout).toEqual([]);
  });

  it('een controlevraag staat open; alleen het antwoord is een uitklapblok', () => {
    // Bij robotica stonden vijftig vragen in een dicht blok Controlevraag naast
    // een dicht blok Antwoord: je klikte even makkelijk eerst op het antwoord.
    const fout = perLes((les) =>
      /<summary>\s*Controlevraag\s*<\/summary>/.test(les.bron) ? [les.naam] : [],
    );
    expect(fout).toEqual([]);
  });
});

describe('de rij tabbladen en stappen', () => {
  it('geen twee schermen en geen twee tabbladen van een les heten hetzelfde', () => {
    // De knop zegt dan "Volgende: Voorspel" voor een andere vraag, en een link
    // naar het tabblad is dubbelzinnig.
    const fout = perLes((les) => {
      const dubbel = (namen: string[]) => namen.filter((n, i) => namen.indexOf(n) !== i);
      const namen = new Set([
        ...dubbel(tabsVan(les.schermen)),
        ...dubbel(les.schermen.map((s) => s.naam)),
      ]);
      return [...namen].map((naam) => `${les.naam}: ${naam}`);
    });
    expect(fout).toEqual([]);
  });

  it('geen stap heet "Stap 1", en geen scherm "Er gaat iets mis?"', () => {
    // De knop van een stap nummert al. En een stap "Er gaat iets mis?" naast het
    // tabblad Er gaat iets mis is niet uit elkaar te houden.
    const fout = perScherm((s) =>
      /› Stap \d|(^| › )Er gaat iets mis\?$/.test(s.naam) ? [waar(s)] : [],
    );
    expect(fout).toEqual([]);
  });

  it('de rij past op één regel', () => {
    // Een tweede regel kost elk scherm veertig pixels. Naast de lessenlijst is op
    // 1280 pixels, met de schuifbalk van Windows, 933 pixels over; tabBreedte
    // rekent met de breedte van elke letter, en tussen twee tabbladen zit 2. Het
    // echte getal meet alleen een browser (scripts/meet-les-tabs.mjs).
    const fout = perLes((les) => {
      const labels = [...new Set(les.schermen.map((s) => s.opTab))];
      const breedte = labels.reduce((som, l) => som + tabBreedte(l), 0) + 2 * (labels.length - 1);
      return breedte > 933
        ? [`${les.naam}: ${labels.length} tabbladen, ongeveer ${Math.round(breedte)} px`]
        : [];
    });
    expect(fout).toEqual([]);
  });

  it('geen les heeft een eigen regel met de vorige en de volgende les', () => {
    // De knoppen onderaan elk tabblad doen dat, uit de lessenlijst. Een pijl
    // midden in een zin is een menupad (Editor → Editor Layout). De Lego-auto
    // van robotica heeft zo'n regel nog onder elk deel.
    const NAVIGATIE =
      /^(\[?←|\*\*Volgende:\*\*|Volgende( les)?:)|→\]\([^)]*\)\s*$|\*\*Volgende:\*\*.*→\s*$/m;
    for (const regel of [
      '← [Deel 4](site:godot/docs/x) · **Volgende:** [Deel 6](site:godot/docs/y) →',
      'Volgende les: [Deel 6](site:godot/docs/y)',
      '[← Deel 4](site:godot/docs/x) | [Deel 6 →](site:godot/docs/y)',
    ])
      expect(regel, regel).toMatch(NAVIGATIE);
    expect('Ga naar **Editor** → **Editor Layout** → **Default**.').not.toMatch(NAVIGATIE);
    const fout = perLes((les) =>
      les.naam.startsWith('lego_auto/') || !NAVIGATIE.test(les.bron) ? [] : [les.naam],
    );
    expect(fout).toEqual([]);
  });
});
