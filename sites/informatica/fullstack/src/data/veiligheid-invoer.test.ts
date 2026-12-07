import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import sidebars from '../../sidebars';

// Een endpoint dat een bezoeker met ?naam= een bestand laat kiezen, stuurt met
// FileResponse(f"static/pages/{naam}") ook ../../main.py terug: nagedraaid
// met fastapi 0.142, een 200 met de code van de server. Met een
// path-parameter (/pagina/{naam}) gaf hetzelfde een 404, want een
// path-parameter houdt op bij een /. Dat is geluk en geen controle, dus de les
// in Invoer controleren laat de query-parameter zien en zet er een lijst met
// wat mag tegenover. Deze test pint die les vast, en weert in de hele cursus
// een parameter van een endpoint in FileResponse(f"…") zonder controle tegen
// een lijst, tenzij het blok met {/* onveilig-voorbeeld: reden */} bewust de
// fout toont.

const DOCS = fileURLToPath(new URL('../../docs', import.meta.url));
const LES = join(DOCS, 'veiligheid/invoer/paden.mdx');

function bestanden(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) return bestanden(pad);
    return /\.mdx?$/.test(naam) ? [pad] : [];
  });
}

type Blok = { code: string; gemarkeerd: boolean };

function pythonBlokken(tekst: string): Blok[] {
  return [...tekst.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)].map((m) => {
    const ervoor = tekst.slice(Math.max(0, (m.index ?? 0) - 300), m.index);
    return {
      code: m[1],
      gemarkeerd: /\{\/\* onveilig-voorbeeld: \S[^*]*\*\/\}\s*(<CodeUitleg>\s*)?$/.test(ervoor),
    };
  });
}

// Per FileResponse(f"…") de parameters van het endpoint die erin staan zonder
// dat de functie ze eerder met `if <naam> not in` tegen een lijst houdt.
function ongecontroleerd(code: string): string[] {
  const fouten: string[] = [];
  for (const functie of code.split(/^(?=\s*async def |\s*def )/m)) {
    const kop = functie.match(/def \w+\(([\s\S]*?)\):/);
    if (!kop) continue;
    const parameters = [...kop[1].matchAll(/(\w+)\s*:/g)].map((p) => p[1]);
    for (const r of functie.matchAll(/FileResponse\(f(["'])([\s\S]*?)\1/g)) {
      const ervoor = functie.slice(0, r.index);
      for (const [, inhoud] of r[2].matchAll(/\{([^{}]+)\}/g)) {
        const naam = inhoud.match(/^\s*(\w+)/)?.[1];
        if (!naam || !parameters.includes(naam)) continue;
        if (new RegExp(`if ${naam} not in [A-Z_]+:`).test(ervoor)) continue;
        fouten.push(`{${inhoud}}`);
      }
    }
  }
  return fouten;
}

describe('een bestandsnaam van een bezoeker', () => {
  it('de controle herkent de fout en laat een lijst met wat mag door', () => {
    const fout = 'async def p(naam: str):\n    return FileResponse(f"static/pages/{naam}")';
    const goed =
      'async def p(naam: str):\n    if naam not in PAGINAS:\n        raise HTTPException(status_code=404)\n    return FileResponse(f"static/pages/{naam}")';
    const vast = 'async def p():\n    return FileResponse("static/pages/home.html")';
    expect(ongecontroleerd(fout)).toEqual(['{naam}']);
    expect(ongecontroleerd(goed)).toEqual([]);
    expect(ongecontroleerd(vast)).toEqual([]);
  });

  it('de les staat in Invoer controleren, vlak voor de praktijk', () => {
    type Categorie = { type: string; label: string; items: string[] };
    const invoer = (sidebars.veiligheidSidebar as unknown as Categorie[]).find(
      (c) => c.type === 'category' && c.label === 'Invoer controleren',
    );
    expect(invoer?.items.slice(-2)).toEqual([
      'veiligheid/invoer/paden',
      'veiligheid/invoer/praktijk',
    ]);
    expect(existsSync(LES)).toBe(true);
  });

  it('de les toont het gat met een query-parameter, als bewust fout voorbeeld', () => {
    const tekst = readFileSync(LES, 'utf8');
    const onveilig = pythonBlokken(tekst).filter((b) => ongecontroleerd(b.code).length > 0);
    // De query-parameter in de hoofdtekst en de path-parameter in opdracht 1.
    expect(onveilig.map((b) => b.code.split('\n')[0])).toEqual([
      '@app.get("/pagina")',
      '@app.get("/pagina/{naam}")',
    ]);
    expect(onveilig.every((b) => b.gemarkeerd)).toBe(true);
    // Nagedraaide uitvoer: de query-parameter geeft main.py, de path-parameter
    // een 404, de lijst een 404.
    expect(tekst).toContain('httpx.get(adres + "?naam=../../main.py")');
    expect(tekst).toContain('../../main.py -> 404');
    expect(tekst).toMatch(/```\n200\n404\n```/);
  });

  it('de stand van main.py houdt de naam tegen een lijst, en houdt de endpoints van les 5', () => {
    const tekst = readFileSync(LES, 'utf8');
    const stand =
      pythonBlokken(tekst.slice(tekst.indexOf('<summary>Zo ziet je `main.py` er nu uit')))[0]
        ?.code ?? '';
    expect(stand).toContain('PAGINAS = ["home.html", "over.html"]');
    expect(stand).toContain('if naam not in PAGINAS:');
    expect(stand).toContain('from fastapi.responses import FileResponse');
    expect(stand).toContain('@app.post("/bericht")');
    expect(stand).toContain('STEMMINGEN');
    expect(ongecontroleerd(stand)).toEqual([]);
  });

  for (const pad of bestanden(DOCS)) {
    const blokken = pythonBlokken(readFileSync(pad, 'utf8')).filter(
      (b) => !b.gemarkeerd && b.code.includes('FileResponse(f'),
    );
    if (blokken.length === 0) continue;
    it(`${relative(DOCS, pad)}: elke bestandsnaam van een bezoeker gaat eerst langs een lijst`, () => {
      for (const blok of blokken) expect(ongecontroleerd(blok.code)).toEqual([]);
    });
  }
});

describe('de lessen van Invoer controleren lopen zonder raadsel', () => {
  const MAP = join(DOCS, 'veiligheid/invoer');
  const lees = (stap: string) => readFileSync(join(MAP, `${stap}.mdx`), 'utf8');
  const blokMetIndex = (tekst: string) =>
    [...tekst.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)].map((m) => ({
      code: m[1],
      index: m.index ?? 0,
    }));

  it('de ruwe grens van tien miljoen tekens staat in een eigen script, groot.py blijft een miljoen', () => {
    // Stond de ruwe grens in groot.py, dan gaf opdracht 2 (vijf keer groot.py)
    // vijf keer een 400 in plaats van zes regels [Sara] 1000000 tekens, en
    // gaf groot.py in les 2 een 400 plus een TypeError.
    const tekst = lees('maxlength');
    const tienMiljoen = blokMetIndex(tekst).filter((b) => b.code.includes('10_000_000'));
    expect(tienMiljoen.length).toBe(1);
    expect(tekst.slice(Math.max(0, tienMiljoen[0].index - 400), tienMiljoen[0].index)).toContain(
      '`te_groot.py`',
    );
    for (const stap of ['maxlength', 'grenzen']) {
      const groot = blokMetIndex(lees(stap)).filter(
        (b) => b.code.includes('"a" * ') && b.code.includes('bericht = '),
      );
      const zonderTeGroot = groot.filter((b) => !b.code.includes('10_000_000'));
      expect(zonderTeGroot.length, stap).toBeGreaterThan(0);
      for (const b of zonderTeGroot) expect(b.code, stap).toContain('"a" * 1_000_000');
    }
    const opdracht = tekst.slice(tekst.indexOf('### Opdracht 2'));
    expect(opdracht).toContain('`1_000_000`');
    expect(opdracht).toContain('`[Sara] 300 tekens`');
  });

  it('de eerste les zegt waar main.py en static komen voordat de code komt', () => {
    const tekst = lees('startbestand');
    const voorCode = tekst.slice(0, blokMetIndex(tekst)[0].index);
    expect(voorCode).toContain('`main.py`');
    expect(voorCode).toContain('`static`');
  });

  it('het diagram in les 3 verklapt niet wat les 5 laat ontdekken', () => {
    // Les 5 laat de leerling zelf zien dat een naam van spaties langs
    // max_length komt; de stap in het diagram linkt er alleen naartoe.
    const bron = readFileSync(
      fileURLToPath(new URL('../components/VerzoekCyclus/index.tsx', import.meta.url)),
      'utf8',
    );
    const stappen = bron.slice(bron.indexOf('const INVOER_STAPPEN'));
    const stap = stappen
      .slice(0, stappen.indexOf('];'))
      .split(/\n {2}\{/)
      .find((s) => s.includes("to: '/docs/veiligheid/invoer/inhoud'"));
    expect(stap).toBeDefined();
    expect(stap).not.toMatch(/spatie/i);
  });

  it('een nieuwe bericht_plaatsen zegt wat er van opdracht 2 van les 5 blijft', () => {
    // De stand van les 5 heeft de controle op het bericht niet; wie de opdracht
    // deed, gooide hem anders zonder één woord weg.
    const tekst = lees('getallen');
    expect(tekst).toMatch(
      /opdracht 2 van\s+\[les 5\]\(site:fullstack\/docs\/veiligheid\/invoer\/inhoud\)/,
    );
  });

  it('de 500 van een pagina die niet bestaat, ziet de leerling zelf', () => {
    // De les zei "met het endpoint van daarnet gaf oeps.html een 500" over iets
    // wat de leerling nooit probeerde.
    const tekst = lees('paden');
    const lijst = tekst.indexOf('PAGINAS = [');
    expect(tekst.indexOf('?naam=oeps.html')).toBeGreaterThan(-1);
    expect(tekst.indexOf('?naam=oeps.html')).toBeLessThan(lijst);
    expect(
      tekst.indexOf('RuntimeError: File at path static/pages/oeps.html does not exist.'),
    ).toBeLessThan(lijst);
  });

  it('opdracht 1 belooft niet dat {naam:path} met .html erachter de code teruggeeft', () => {
    // Nagedraaid: met {naam:path} geeft /pagina/..%2F..%2Fmain een 500, want
    // main.html bestaat niet. Het blijft geluk, maar het gat is niet "er weer".
    const tekst = lees('paden');
    const antwoord = tekst.slice(tekst.indexOf('### Opdracht 1'), tekst.indexOf('### Opdracht 2'));
    expect(antwoord).toContain('{naam:path}');
    expect(antwoord).toContain('`500`');
    expect(antwoord).not.toContain('is het gat er weer');
  });

  it('een 422 lezen belooft geen pagina die de cursus niet bouwt', () => {
    expect(lees('fouten-lezen')).not.toContain('nette pagina');
  });
});

describe('een nieuwe import in Invoer controleren', () => {
  // In De inhoud controleren stond "voeg HTTPException toe aan de import"
  // alleen in de uitleg bij één regel. Wie hem miste, kreeg een 500 en in
  // spaties.py een JSONDecodeError die nergens stond (nagedraaid met fastapi
  // 0.162). Een les die een naam importeert die de stand ervoor niet had, zegt
  // dat in de lopende tekst, en noemt de NameError bij Er gaat iets mis.
  const MAP = join(DOCS, 'veiligheid/invoer');
  const categorie = (
    sidebars.veiligheidSidebar as unknown as (string | { label: string; items: string[] })[]
  ).find((i) => typeof i !== 'string' && i.items[0] === 'veiligheid/invoer/startbestand') as {
    items: string[];
  };
  const stand = (tekst: string) => {
    const i = tekst.indexOf('<summary>Zo ziet je `main.py` er nu uit</summary>');
    return i === -1 ? '' : (tekst.slice(i).match(/```python[^\n]*\n([\s\S]*?)```/)?.[1] ?? '');
  };
  const namen = (code: string) =>
    new Set(
      [...code.matchAll(/^from \S+ import (.+)$/gm)].flatMap((m) =>
        m[1].split(',').map((n) => n.trim()),
      ),
    );

  it('elke nieuwe naam staat in de lopende tekst en zijn NameError bij Er gaat iets mis', () => {
    const fout: string[] = [];
    let vorige = new Set<string>();
    for (const id of categorie.items) {
      const tekst = readFileSync(join(MAP, `${id.split('/').pop()}.mdx`), 'utf8');
      const nu = stand(tekst);
      if (!nu) continue;
      const mis = tekst.split(/^## Er gaat iets mis\s*$/m)[1]?.split(/^## /m)[0] ?? '';
      const lopend = tekst
        .split(/^## Er gaat iets mis\s*$/m)[0]
        .replace(/<CodeUitleg>[\s\S]*?<\/CodeUitleg>/g, '')
        .replace(/<details>[\s\S]*?<\/details>/g, '');
      if (vorige.size) {
        for (const naam of namen(nu)) {
          if (vorige.has(naam)) continue;
          if (!new RegExp(`import [^\\n]*\\b${naam}\\b`).test(lopend))
            fout.push(`${id}: de import van ${naam} staat niet in de lopende tekst`);
          if (!mis.includes(`NameError: name '${naam}' is not defined`))
            fout.push(`${id}: geen NameError voor ${naam} bij Er gaat iets mis`);
        }
      }
      vorige = namen(nu);
    }
    expect(fout).toEqual([]);
  });
});

describe('Invoer controleren, na de doorloop van december 2026', () => {
  // Een leerling-doorloop draaide elk script van de reeks na. Wat hij vond,
  // staat hieronder vast. De regels voor scripts en schermen zijn dezelfde als
  // in veiligheid-zichtbaar.test.ts.
  const MAP = join(DOCS, 'veiligheid/invoer');
  const lees = (stap: string) => readFileSync(join(MAP, `${stap}.mdx`), 'utf8');
  const STAPPEN = readdirSync(MAP).map((n) => n.slice(0, -4));
  const sectie = (tekst: string, kop: string) =>
    tekst.split(new RegExp(`^${kop}\\s*$`, 'm'))[1]?.split(/^## /m)[0] ?? '';
  const require = createRequire(import.meta.url);
  const GEDEELD = '../../../../../packages/shared/plugins';
  const { schermenVan } = require(`${GEDEELD}/les-schermen.js`);
  const { mdxParser } = require(`${GEDEELD}/werkvormen.js`);

  // Een script dat de les neerzet, krijgt een zin met `python x.py` voordat de
  // uitvoer of het Gelukt-blok komt. spaties.py, cijfer.py, stemming.py,
  // pagina.py en paden.py hadden die niet.
  function scriptsZonderDraai(tekst: string): string[] {
    const fout: string[] = [];
    for (const m of tekst.matchAll(/\{\/\* bestand: ([\w/]+\.py) \*\/\}/g)) {
      const naam = m[1];
      const rest = tekst.slice((m.index ?? 0) + m[0].length);
      const einden = [
        rest.search(new RegExp(`\\{/\\* draai: ${naam.replace('.', '\\.')}`)),
        rest.search(/^Uitvoer/m),
        rest.indexOf('<Gelukt>'),
      ].filter((i) => i >= 0);
      const stuk = rest.slice(0, einden.length ? Math.min(...einden) : rest.length);
      // De zin mag ook in de alinea vlak voor het script staan ("Maak … en
      // draai het met `python x.py`:"). Dan blijft "Uitvoer:" direct onder de
      // code, en zet de les code en uitvoer naast elkaar (LesVoorbeeld).
      const voor = tekst.slice(0, m.index).trimEnd();
      const alinea = voor.slice(voor.lastIndexOf('\n\n') + 2);
      if (!`${alinea}\n${stuk}`.includes(`python ${naam}`)) fout.push(naam);
    }
    return fout;
  }

  it.each(STAPPEN)('%s: elk script krijgt een zin met python <script>', (stap) => {
    expect(scriptsZonderDraai(lees(stap))).toEqual([]);
  });

  it.each(STAPPEN)('%s: geen scherm begint met Uitvoer of met het Gelukt-blok', async (stap) => {
    const parse = await mdxParser();
    const schermen = schermenVan(lees(stap), parse, {
      velden: ['VerzoekCyclus', 'Gelukt'],
      volScherm: true,
      stapNaam: true,
    }) as { naam: string; blokken: { soort: string; tekst: string }[] }[];
    const fout = schermen
      .filter((s) => {
        const eerste = s.blokken[0];
        if (!eerste) return false;
        if (eerste.soort === 'tekst' && /^\s*Uitvoer\b/.test(eerste.tekst)) return true;
        return eerste.soort === 'veld' && s.naam !== 'main.py';
      })
      .map((s) => s.naam);
    expect(fout).toEqual([]);
  });

  it('de eerste les zegt wat te doen als een oude server poort 8000 nog bezet', () => {
    // De server van Wat je server laat zien draait in het oude venster door;
    // de nieuwe start niet, en het formulier geeft {"detail":"Not Found"}.
    const mis = sectie(lees('startbestand'), '## Er gaat iets mis');
    expect(mis).toContain('### Address already in use');
    expect(mis).toContain('[WinError 10048]');
    expect(mis).toContain('{"detail":"Not Found"}');
    expect(mis).toContain('Ctrl+C');
  });

  it('de controlevraag van maxlength vraagt iets anders dan opdracht 1', () => {
    // Beide gingen over 300 tekens zonder de grens uit de HTML.
    const tekst = lees('maxlength');
    const vraag = tekst.match(/<Voorspel soort="Controlevraag" vraag="([^"]+)"/)?.[1] ?? '';
    expect(tekst).toContain('### Opdracht 1: Predict - 300 tekens');
    expect(vraag).not.toMatch(/\b300\b/);
  });

  it('les 3 zegt niet dat de controle uit les 5 er al is', () => {
    expect(lees('grenzen')).not.toMatch(/komt nu langs twee controles/);
  });

  it('de praktijk heeft Wat grote sites nog meer doen als eigen tabblad', () => {
    // Als #### stond het in de stap Een 422 zegt genoeg, en vond een test met
    // toContain de kop toch.
    const tekst = lees('praktijk');
    expect(tekst).toMatch(/^## Wat jij zelf doet$/m);
    expect(tekst).toMatch(/^## Wat grote sites nog meer doen$/m);
  });

  it('een vraag van de praktijk mag het antwoord van deze pagina halen, en zegt dat', () => {
    // De upload van 2 GB staat alleen in een uitklapblok op deze pagina.
    const opdracht = sectie(lees('praktijk'), '## Opdracht: welke aanpak past\\?');
    expect(opdracht.split('<details>')[0]).toMatch(/van deze pagina/);
  });

  it('alleen letters en cijfers is ook in Python alleen a tot en met z en 0 tot en met 9', () => {
    // isalnum() laat ook José, ² en een Cyrillische Ѕаrа door.
    const tekst = lees('praktijk');
    expect(tekst).toContain('naam.isascii() and naam.isalnum()');
    expect(tekst).not.toContain('laat precies dat door');
  });
});
