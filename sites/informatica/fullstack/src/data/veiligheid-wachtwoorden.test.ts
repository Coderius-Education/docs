import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import sidebars from '../../sidebars';

// Een leerling-doorloop van de reeks Wachtwoorden en Beveilig je eigen
// project (december 2026) vond geen fout die blokkeerde, wel dit:
// - pogingen.mdx zei dat de limiet "boven /wijzig" gaat. Wie dat letterlijk
//   deed, zette hem boven @app.post, en dan telt slowapi stil niets. Het
//   script testte alleen /inloggen, dus dat viel nooit op.
// - Een vergeten import gaf hetzelfde symptoom als een fout die Er gaat iets
//   mis wel noemde: zonder VerifyMismatchError stopte inloggen.py met de
//   JSONDecodeError van "Een oude hash in de database". hashlib, PasswordHasher
//   en Request hadden ook geen NameError.
// - Tim had vier wachtwoorden, en een controlevraag ("Je zet … tim erbij.
//   Daarna draai je …") liet de leerling zijn database veranderen.
// - De limiet op /registreer stond alleen in het antwoord van een opdracht.
// - Zes controlevragen vroegen terug wat er net stond.
// - Een scherm begon met "Draai het …" over het script van het scherm ervoor.
// - Beveilig je eigen project noemde de grens op het wachtwoordveld niet, en
//   had geen proef voor de hashes in de database.

const require = createRequire(import.meta.url);
const GEDEELD = '../../../../../packages/shared/plugins';
const { schermenVan } = require(`${GEDEELD}/les-schermen.js`);
const { mdxParser } = require(`${GEDEELD}/werkvormen.js`);

const VEILIGHEID = fileURLToPath(new URL('../../docs/veiligheid', import.meta.url));
const MAP = join(VEILIGHEID, 'wachtwoorden');

type Categorie = { type: string; items: string[] };
const stappen = (
  (sidebars.veiligheidSidebar as unknown as (string | Categorie)[]).find(
    (c): c is Categorie =>
      typeof c !== 'string' && c.items[0]?.startsWith('veiligheid/wachtwoorden/'),
  )?.items ?? []
).map((id) => id.slice('veiligheid/wachtwoorden/'.length));

const lees = (stap: string) => readFileSync(join(MAP, `${stap}.mdx`), 'utf8');
const lessen = stappen.filter((s) => s !== 'praktijk');
const zonderUitklap = (tekst: string) => tekst.replace(/<details>[\s\S]*?<\/details>/g, '');
const erGaatIetsMis = (tekst: string) =>
  tekst.split(/^## Er gaat iets mis\s*$/m)[1]?.split(/^## /m)[0] ?? '';
const stand = (tekst: string) => {
  const i = tekst.indexOf('<summary>Zo ziet je `main.py` er nu uit</summary>');
  return i === -1 ? '' : (tekst.slice(i).match(/```python[^\n]*\n([\s\S]*?)```/)?.[1] ?? '');
};
const blokNa = (tekst: string, marker: string) => {
  const i = tekst.indexOf(marker);
  return i === -1 ? '' : (tekst.slice(i).match(/```python[^\n]*\n([\s\S]*?)```/)?.[1] ?? '');
};

describe('de reeks Wachtwoorden', () => {
  it('vindt de lessen in de sidebar', () => {
    expect(stappen[0]).toBe('startbestand');
    expect(stappen).toContain('inloggen');
    expect(stappen).toContain('pogingen');
    expect(stappen.at(-1)).toBe('praktijk');
  });
});

describe('een limiet staat onder @app.post, en het script test elk endpoint met een limiet', () => {
  it('geen zin zegt dat @limiter.limit "boven" een endpoint komt', () => {
    // "Zet dus ook boven `/wijzig` een `@limiter.limit`" leest als: boven
    // @app.post("/wijzig"). Boven @app.post mag alleen in de uitleg van die fout.
    const fout: string[] = [];
    for (const stap of stappen) {
      const proza = lees(stap).replace(/```[\s\S]*?```/g, '');
      for (const zin of proza.split(/(?<=[.:])\s+/)) {
        if (/@limiter\.limit|limiet/.test(zin) && /boven `?\/[a-z]/.test(zin))
          fout.push(`${stap}: ${zin.replace(/\s+/g, ' ').slice(0, 90)}`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('elk endpoint in de stand van pogingen heeft een limiet', () => {
    const code = stand(lees('pogingen'));
    const endpoints = [...code.matchAll(/^@app\.post\("([^"]+)"\)\n(.*)$/gm)];
    expect(endpoints.length).toBe(3);
    for (const [, pad, volgende] of endpoints)
      expect(volgende, pad).toBe('@limiter.limit("5/minute")');
  });

  it('de hoofdtekst van pogingen noemt de limiet op /registreer, niet alleen een antwoord', () => {
    const tekst = lees('pogingen');
    const hoofdtekst = zonderUitklap(tekst.split(/^## Er gaat iets mis\s*$/m)[0]);
    const limiet = hoofdtekst.split(/^### De limiet in het endpoint$/m)[1] ?? '';
    expect(limiet).toContain('`/registreer`');
  });

  it('pogingen.py probeert elk endpoint dat een wachtwoord controleert', () => {
    // Een limiet die stil niet werkt, ziet alleen een script dat hem raakt.
    const tekst = lees('pogingen');
    const script = blokNa(tekst, '{/* bestand: pogingen.py */}');
    const code = stand(tekst);
    const metVerify = [...code.matchAll(/^@app\.post\("([^"]+)"\)/gm)]
      .map((m) => m[1])
      .filter((pad) => {
        const begin = code.indexOf(`@app.post("${pad}")`);
        const eind = code.indexOf('\n@app.', begin + 1);
        return code.slice(begin, eind === -1 ? undefined : eind).includes('ph.verify');
      });
    expect(metVerify).toEqual(['/inloggen', '/wijzig']);
    for (const pad of metVerify) expect(script, pad).toContain(`"${pad}"`);
    const gelukt = tekst.slice(tekst.indexOf('<Gelukt>'), tekst.indexOf('</Gelukt>'));
    expect(gelukt).toContain('/wijzig: [200, 200, 200, 200, 200, 429]');
  });
});

describe('elke nieuwe import heeft zijn NameError bij Er gaat iets mis', () => {
  // Ook `import hashlib`, niet alleen `from … import`. Een les die meer namen
  // uit één pakket tegelijk binnenhaalt (de vier van slowapi), heeft één fout
  // met een NameError, en noemt de andere namen daarbij.
  const namen = (code: string) =>
    new Set([
      ...[...code.matchAll(/^from \S+ import (.+)$/gm)].flatMap((m) =>
        m[1].split(',').map((n) => n.trim()),
      ),
      ...[...code.matchAll(/^import (\w+)$/gm)].map((m) => m[1]),
    ]);

  it('vindt de lessen die een naam importeren', () => {
    expect(lessen.filter((stap) => stand(lees(stap))).length).toBeGreaterThanOrEqual(7);
  });

  it('per nieuwe naam: zijn NameError, of hij staat bij een NameError in dezelfde les', () => {
    const fout: string[] = [];
    let vorige: Set<string> | null = null;
    for (const stap of lessen) {
      const tekst = lees(stap);
      const nu = stand(tekst);
      if (!nu) continue;
      const mis = erGaatIetsMis(tekst);
      if (vorige) {
        for (const naam of namen(nu)) {
          if (vorige.has(naam)) continue;
          const eigen = mis.includes(`NameError: name '${naam}' is not defined`);
          const genoemd = /NameError: name '/.test(mis) && mis.includes(`\`${naam}\``);
          if (!eigen && !genoemd) fout.push(`${stap}: ${naam}`);
        }
      }
      vorige = namen(nu);
    }
    expect(fout).toEqual([]);
  });

  it('elke NameError heeft een eigen kop', () => {
    for (const stap of ['hash-opslaan', 'registreren', 'inloggen', 'pogingen']) {
      expect(erGaatIetsMis(lees(stap)), stap).toMatch(
        /^### NameError: name '\w+' is not defined$/m,
      );
    }
  });
});

describe('hetzelfde personage heeft overal hetzelfde wachtwoord', () => {
  // Sara wijzigt haar wachtwoord in les 9, dat is de les zelf. Wie geen
  // account heeft (Bob), staat alleen in een inlogpoging.
  const WIJZIGT = new Set(['sara']);

  const wachtwoorden = () => {
    const per = new Map<string, Set<string>>();
    const zet = (naam: string, ww: string, stap: string) => {
      const n = naam.toLowerCase();
      if (WIJZIGT.has(n)) return;
      if (!per.has(n)) per.set(n, new Set());
      per.get(n)?.add(`${ww.trim()} (${stap})`);
    };
    for (const stap of stappen) {
      const tekst = lees(stap);
      // Een registratie in een script: de tuples in een blok dat /registreer post.
      for (const [, code] of tekst.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)) {
        if (code.includes('/registreer'))
          for (const [, n, w] of code.matchAll(/\("(\w+)", "([^"]+)"\)/g)) zet(n, w, stap);
        // Een hash die een script zelf in de database zet (tim.py).
        const db = code.match(/db\["(\w+)"\] = \w+/);
        const hash = code.match(/\.hash\("([^"]+)"\)/);
        if (db && hash) zet(db[1], hash[1], stap);
      }
      // In de tekst: "Tim, registreert met het wachtwoord `…`", ook in een vraag.
      const proza = tekst.replace(/```[\s\S]*?```/g, '');
      for (const [, n, w1, w2] of proza.matchAll(
        /\b([A-Za-z]+),? (?:registreert )?met (?:het wachtwoord|de wachtzin)\s+(?:`([^`]+)`|([^\s,.?`"]+))/g,
      ))
        zet(n, w1 ?? w2, stap);
      // En een tuple in een tip: `("tim", "…")`.
      for (const [, n, w] of proza.matchAll(/`\("(\w+)", "([^"]+)"\)`/g)) zet(n, w, stap);
    }
    return per;
  };

  it('vindt Tim, ook in een vraag', () => {
    const tim = [...(wachtwoorden().get('tim') ?? [])];
    expect(tim.some((w) => w.includes('(startbestand)'))).toBe(true);
    expect(tim.some((w) => w.includes('(rehash)'))).toBe(true);
  });

  it('elk personage heeft één wachtwoord in de hele reeks', () => {
    const fout = [...wachtwoorden()]
      .map(([naam, alle]) => [naam, new Set([...alle].map((w) => w.replace(/ \(.*\)$/, '')))])
      .filter(([, uniek]) => (uniek as Set<string>).size > 1)
      .map(([naam]) => `${naam}: ${[...(wachtwoorden().get(naam as string) ?? [])].join(', ')}`);
    expect(fout).toEqual([]);
  });

  it('een controlevraag laat de leerling niets aan zijn database veranderen', () => {
    // "Je zet … erbij. Daarna draai je het script" is een opdracht in een
    // vraag. Een geval om over na te denken begint met "Stel dat".
    const fout = lessen.filter((stap) => {
      const vraag = lees(stap).match(/<Voorspel soort="Controlevraag" vraag="([^"]+)"/)?.[1] ?? '';
      return (
        /\b[Jj]e (zet|draait|voegt|registreert|maakt)\b|\bdraai je\b/.test(vraag) &&
        !/^Stel dat\b/.test(vraag)
      );
    });
    expect(fout).toEqual([]);
  });
});

describe('een controlevraag gaat over een nieuw geval', () => {
  // Per les het stuk van de vraag dat het nieuwe geval is. Dat staat in de
  // vraag, en nergens in de les ervoor: de vraag toetst het idee op iets wat
  // de leerling nog niet las. Een nieuwe les komt hier ook in, met zijn geval.
  const NIEUW: Record<string, string> = {
    startbestand: 'tim',
    'gewone-tekst': 'usb-stick',
    hash: 'eerste en laatste teken',
    'hash-opslaan': 'als wachtwoord de code',
    zout: 'als zout de naam',
    traag: 'tien meestgebruikte',
    registreren: 'alleen het laatste stuk',
    inloggen: 'pas als een naam niet bestaat',
    wijzigen: '/hernoem',
    rehash: 'time_cost=4',
    pogingen: '/opzeggen',
  };

  it('elke les heeft een geval', () => {
    expect(Object.keys(NIEUW).sort()).toEqual([...lessen].sort());
  });

  // Als los woord: "tim" telde ook in "optimaal" en in `time_cost`.
  const alsWoord = (geval: string) =>
    new RegExp(
      `(?<![\\p{L}\\d_])${geval.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![\\p{L}\\d_])`,
      'iu',
    );

  it.each(Object.entries(NIEUW))(
    '%s: de vraag noemt "%s", en de tekst ervoor niet',
    (stap, geval) => {
      const tekst = lees(stap);
      const i = tekst.indexOf('<Voorspel soort="Controlevraag"');
      const vraag = tekst.slice(i).match(/vraag="([^"]+)"/)?.[1] ?? '';
      const ervoor = tekst.slice(0, i).replace(/<Voorspel[\s\S]*?<\/Voorspel>/g, '');
      expect(vraag).toMatch(alsWoord(geval));
      expect(ervoor).not.toMatch(alsWoord(geval));
    },
  );

  it('een geval telt als los woord', () => {
    expect('Kies optimaal').not.toMatch(alsWoord('tim'));
    expect('met time_cost=3').not.toMatch(alsWoord('tim'));
    expect('Stel dat Tim registreert').toMatch(alsWoord('tim'));
    expect('een endpoint /hernoem erbij').toMatch(alsWoord('/hernoem'));
  });
});

const parse = await mdxParser();

describe('elk scherm staat op zichzelf', () => {
  it('een stap begint niet met "Draai het" of met code van het scherm ervoor', () => {
    // "Draai het in een tweede terminal" en "`[:31]` toont …" stonden op het
    // scherm na het script: het "het" en de `[:31]` stonden een scherm terug.
    const fout: string[] = [];
    for (const stap of lessen) {
      const schermen = schermenVan(lees(stap), parse, {
        velden: ['VerzoekCyclus', 'Gelukt'],
        volScherm: true,
        stapNaam: true,
      }) as { naam: string; blokken: { soort: string; tekst: string }[] }[];
      for (const s of schermen.slice(1)) {
        const eerste = s.blokken[0];
        if (eerste?.soort === 'tekst' && /^(Draai (het|hem)\b|`\[)/.test(eerste.tekst.trim()))
          fout.push(`${stap} | ${s.naam}: ${eerste.tekst.trim().slice(0, 50)}`);
      }
    }
    expect(fout).toEqual([]);
  });
});

describe('de eerste les zegt wat een server van een vorige reeks doet', () => {
  it('Er gaat iets mis noemt een bezette poort, in de vorm van fastapi dev', () => {
    const mis = erGaatIetsMis(lees('startbestand'));
    expect(mis).toContain('### Address already in use');
    expect(mis).toContain('[WinError 10048]');
  });
});

describe('Beveilig je eigen project', () => {
  const tekst = readFileSync(join(VEILIGHEID, 'eigen-project.mdx'), 'utf8');

  it('het wachtwoordveld krijgt een ruime max_length en geen strip()', () => {
    const sectie = tekst.split(/^## Wachtwoorden$/m)[1]?.split(/^## /m)[0] ?? '';
    const punt = sectie.split(/^- \[ \] /m).find((p) => p.includes('wachtwoordveld')) ?? '';
    expect(punt).toContain('`max_length`');
    expect(punt).toContain('`strip()`');
  });

  it('de proef zoals een bezoeker kijkt ook of de hashes Argon2 zijn', () => {
    const proef = tekst.split(/^## Test het zoals een bezoeker$/m)[1] ?? '';
    expect(proef).toContain('`$argon2id$`');
  });

  it('een 404 op /docs hoort bij een server die openstaat, net als in de lijst', () => {
    const proef = tekst.split(/^## Test het zoals een bezoeker$/m)[1] ?? '';
    const zin = proef.split(/(?<=\.)\s/).find((z) => z.includes('`404`')) ?? '';
    expect(zin).toMatch(/openzet/);
  });
});

// De review van PR #284 (december 2026).
describe('Wachtwoorden, na de review van december 2026', () => {
  it('Doe de test van pogingen laat het hele script in zijn vak staan', () => {
    // Met het danger-blok en vier regels tekst erboven stonden 12 van de 14
    // regels van pogingen.py in beeld (gemeten op 1280×720): codes.append en
    // de print van /wijzig vielen onder de rand. Hoogstens 65 woorden boven
    // het script.
    const test =
      lees('pogingen')
        .split(/^## Doe de test$/m)[1]
        ?.split('```python')[0] ?? '';
    const woorden = test
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
      .replace(/\]\([^)]*\)/g, ']')
      .split(/\s+/)
      .filter(Boolean).length;
    expect(woorden).toBeLessThanOrEqual(65);
  });

  it('de Make-opdracht zegt waarom het wachtwoordveld geen strip() krijgt', () => {
    // "Een ruime max_length, geen strip()" stond alleen in het antwoord, en de
    // reden pas in de praktijk, een les later.
    const tekst = lees('pogingen');
    const opdracht = tekst.split(/^### Opdracht 3: Make - In je eigen project$/m)[1] ?? '';
    const vraag = opdracht.split('<details>')[0];
    expect(vraag).toContain('`strip()`');
    expect(vraag).toMatch(/spaties/);
  });

  it('Beveilig je eigen project zet een kopie van lees_database.py in het project', () => {
    // "Draai lees_database.py uit les 2 in de map van je project": dat script
    // staat in veiligheid-wachtwoorden, niet in het project.
    const tekst = readFileSync(join(VEILIGHEID, 'eigen-project.mdx'), 'utf8');
    const zin = tekst.split(/(?<=\.)\s/).find((z) => z.includes('`lees_database.py`')) ?? '';
    expect(zin).toMatch(/kopie/);
  });
});
