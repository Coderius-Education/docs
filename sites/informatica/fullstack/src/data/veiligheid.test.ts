import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import sidebars from '../../sidebars';

// De reeks Veiligheid heeft per zwakheid een map met stappen: eerst de
// zwakheid (zelf nadoen), dan de oplossing, en als laatste wat er in de
// praktijk nog gebeurt. Elke zwakheid is een reeks kleine lessen met in elke
// les één idee; drie stappen per zwakheid ging te snel.
// Deze test houdt die vorm vast, en bewaakt dat een zelftest zich alleen op
// de eigen computer richt: een ander zijn server aanvallen is strafbaar.

const VEILIGHEID = fileURLToPath(new URL('../../docs/veiligheid', import.meta.url));

const zwakheden = readdirSync(VEILIGHEID).filter((n) =>
  statSync(join(VEILIGHEID, n)).isDirectory(),
);

const lees = (map: string, stap: string) =>
  readFileSync(join(VEILIGHEID, map, `${stap}.mdx`), 'utf8');

// Een les "heeft een endpoint" als een python-blok er een bevat. Een tip die
// "zoek naar `@app.post`" zegt, telt niet.
const heeftEndpoint = (tekst: string) =>
  [...tekst.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)].some((m) => m[1].includes('@app.'));

type Categorie = { type: string; label: string; items: string[] };
const categorieen = (sidebars.veiligheidSidebar as unknown as Categorie[]).filter(
  (c) => c.type === 'category',
);

function stappenVan(map: string): string[] {
  const categorie = categorieen.find((c) => c.items[0]?.startsWith(`veiligheid/${map}/`));
  return (categorie?.items ?? []).map((id) => id.slice(`veiligheid/${map}/`.length));
}

describe('de reeks Veiligheid', () => {
  it('er is minstens één zwakheid', () => {
    expect(zwakheden.length).toBeGreaterThan(0);
  });

  const route = sidebars.veiligheidSidebar as unknown as (string | Categorie)[];
  const eersteMap = (c: Categorie) => c.items[0].split('/')[1];

  it('de route begint met de startpagina en het gereedschap, en eindigt met je eigen project', () => {
    // Zonder startpagina opende de navbar midden in een reeks, zonder te zeggen
    // waar de route over gaat of wat de spelregel is. De afsluiter bundelt wat
    // de leerling op zijn eigen project moet toepassen.
    expect(route.slice(0, 3)).toEqual([
      'veiligheid/index',
      'veiligheid/gereedschap',
      'veiligheid/client',
    ]);
    expect(route.at(-1)).toBe('veiligheid/eigen-project');
  });

  it('de reeksen staan van makkelijk naar moeilijk', () => {
    // Invoer bouwt direct op Server of browser?. DoS stond een tijd als laatste,
    // "want het gaat over infrastructuur", maar het is één decorator en een
    // for-loop: lichter dan Wie mag wat met twee bezoekers en sessies. Nu staat
    // het als derde, en kan Wachtwoorden achteraan de limiet op /inloggen uit
    // DoS gebruiken. Cookies bouwt op de server uit Wie mag wat. Wat je server
    // laat zien gaat voorop: kijken wat er openstaat, nog zonder aanval.
    expect(categorieen.map(eersteMap)).toEqual([
      'zichtbaar',
      'invoer',
      'xss',
      'dos',
      'toegang',
      'cookies',
      'wachtwoorden',
    ]);
  });

  it('"de laatste reeks" is ook echt de laatste', () => {
    // Toen DoS naar voren schoof, zeiden Invoer en Wachtwoorden nog "de
    // laatste reeks, Te veel verzoeken". Een zin met "laatste reeks" linkt naar
    // de laatste reeks; een praktijk die zegt dat het de laatste reeks was,
    // staat ook in de laatste.
    const mappen = categorieen.map(eersteMap);
    const laatste = mappen.at(-1);
    const fout: string[] = [];
    for (const map of zwakheden) {
      for (const stap of stappenVan(map)) {
        const tekst = lees(map, stap).replace(/\s+/g, ' ');
        for (const m of tekst.matchAll(
          /laatste reeks[^.]{0,80}?\]\(site:fullstack\/docs\/veiligheid\/([a-z-]+)\//g,
        )) {
          if (m[1] !== laatste) fout.push(`${map}/${stap}: laatste reeks -> ${m[1]}`);
        }
        if (/Dit was de laatste reeks/.test(tekst) && map !== laatste) {
          fout.push(`${map}/${stap}: zegt dat het de laatste reeks was`);
        }
      }
    }
    expect(fout).toEqual([]);
  });

  it("de losse pagina's richten zich alleen op de eigen computer", () => {
    for (const pagina of ['index', 'gereedschap', 'client', 'eigen-project']) {
      const tekst = readFileSync(join(VEILIGHEID, `${pagina}.mdx`), 'utf8');
      for (const [, host] of tekst.matchAll(/https?:\/\/([^/:"'\s)]+)/g)) {
        expect(['127.0.0.1', 'localhost'], `${pagina}: ${host}`).toContain(host);
      }
      // Een bezoeker die onthoudt gaat verder op de server van het gereedschap,
      // waar de waarschuwing al staat.
      if (pagina !== 'client') expect(tekst, pagina).toMatch(/:::danger\[Alleen je eigen [a-z]+\]/);
    }
  });

  it('elke zwakheid is opgesplitst in kleine lessen, met in elke les één idee', () => {
    // Drie stappen per zwakheid ging te snel: elke les behandelde te veel.
    for (const map of zwakheden) {
      expect(stappenVan(map).length, `veiligheid/${map}`).toBeGreaterThanOrEqual(6);
    }
  });

  for (const map of zwakheden) {
    describe(map, () => {
      const stappen = stappenVan(map);

      it('staat als eigen categorie in de sidebar, met precies de bestanden uit de map', () => {
        expect(
          stappen.length,
          `geen categorie voor veiligheid/${map} in sidebars.ts`,
        ).toBeGreaterThan(2);
        const bestanden = readdirSync(join(VEILIGHEID, map))
          .filter((n) => n.endsWith('.mdx'))
          .map((n) => n.replace(/\.mdx$/, ''))
          .sort();
        expect(bestanden).toEqual([...stappen].sort());
      });

      it('de eerste les zegt waar je werkt en geeft het hele startbestand', () => {
        // Elke reeks begon een nieuwe server, met steeds "gooi de database weg"
        // of "maak een nieuwe map". Nu weet de leerling vooraf waar hij werkt,
        // en heeft hij de hele server bij de hand.
        const tekst = lees(map, stappen[0]);
        expect(tekst, `${map}/${stappen[0]}`).toContain(':::note[Waar je werkt]');
        expect(tekst, `${map}/${stappen[0]}`).toContain(`\`veiligheid-${map}\``);
        const blokken = [...tekst.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]);
        expect(
          blokken.some((b) => b.includes('app = FastAPI()')),
          `${map}/${stappen[0]}`,
        ).toBe(true);
      });

      it('de leerling past het toe op zijn eigen project, vlak voor de praktijk', () => {
        const voorPraktijk = stappen.at(-2) ?? '';
        expect(lees(map, voorPraktijk), `${map}/${voorPraktijk}`).toMatch(
          /### Opdracht \d+: Make - In je eigen project/,
        );
      });

      it('de praktijk begint bij wat je zelf doet, en houdt de rest in uitklapblokken', () => {
        // De praktijkpagina's waren tot 900 woorden met tien nieuwe termen. Nu
        // staat bovenaan wat de leerling zelf doet, en klapt hij open wat hij
        // over grote sites wil lezen.
        const tekst = lees(map, 'praktijk');
        expect(tekst, `${map}/praktijk`).toContain('## Wat jij zelf doet');
        expect(tekst, `${map}/praktijk`).toContain('## Wat grote sites nog meer doen');
        let diepte = 0;
        let inCode = false;
        const zichtbaar: string[] = [];
        for (const regel of tekst.replace(/^---[\s\S]*?---/, '').split('\n')) {
          if (regel.startsWith('```')) inCode = !inCode;
          if (inCode) continue;
          if (regel.startsWith('<details>')) diepte++;
          if (diepte === 0) zichtbaar.push(regel);
          if (regel.startsWith('</details>')) diepte--;
        }
        const woorden = zichtbaar.join(' ').split(/\s+/).filter(Boolean).length;
        expect(woorden, `${map}/praktijk: woorden buiten de uitklapblokken`).toBeLessThan(500);
      });

      it('eindigt met de praktijk', () => {
        expect(stappen.at(-1)).toBe('praktijk');
      });

      it('elke opdracht heeft een antwoord', () => {
        for (const stap of stappen.filter((s) => s !== 'praktijk')) {
          const opdrachten = lees(map, stap)
            .split(/^### /m)
            .slice(1)
            .filter((d) => d.startsWith('Opdracht'));
          expect(opdrachten.length, `${map}/${stap} heeft geen opdracht`).toBeGreaterThan(0);
          for (const opdracht of opdrachten) {
            const deel = opdracht.split(/^## /m)[0];
            expect(deel, `${map}/${stap}: ${opdracht.split('\n')[0]}`).toContain(
              '<summary>Antwoord',
            );
          }
        }
      });

      // In een lange reeks verandert elke les één stuk van main.py. Onderaan
      // staat dan het hele bestand, zodat een leerling die de draad kwijt is
      // weer bij kan komen.
      if (stappen.length > 3) {
        it('elke les die main.py verandert, toont het hele bestand', () => {
          for (const stap of stappen.filter((s) => s !== 'praktijk')) {
            const tekst = lees(map, stap);
            if (!heeftEndpoint(tekst)) continue;
            expect(tekst, `${map}/${stap}`).toContain(
              '<summary>Zo ziet je `main.py` er nu uit</summary>',
            );
          }
        });
      }

      it('elke les met een endpoint heeft ergens het hele main.py', () => {
        // Losse stukken (een endpoint hier, een import daar) laten de leerling
        // zelf een server in elkaar zetten, en daar ging het mis: in XSS en
        // Invoer ontbraken de imports.
        for (const stap of stappen.filter((s) => s !== 'praktijk')) {
          const tekst = lees(map, stap);
          if (!heeftEndpoint(tekst)) continue;
          const blokken = [...tekst.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]);
          // FastAPI(...) mag instellingen hebben, zoals docs_url=None in
          // Wat je server laat zien.
          expect(
            blokken.some((b) => /^app = FastAPI\(/m.test(b) && b.includes('@app.')),
            `${map}/${stap}`,
          ).toBe(true);
        }
      });

      it('een zelftest richt zich alleen op de eigen computer', () => {
        for (const stap of stappen) {
          const tekst = lees(map, stap);
          for (const [, host] of tekst.matchAll(/https?:\/\/([^/:"'\s)]+)/g)) {
            expect(['127.0.0.1', 'localhost'], `${map}/${stap}: ${host}`).toContain(host);
          }
        }
        // De eerste stap met een zelftest waarschuwt ervoor. "Alleen je eigen
        // server", "Alleen je eigen database": wat er eigen moet zijn, hangt
        // af van de zwakheid.
        const eerste = stappen.find((stap) => /127\.0\.0\.1/.test(lees(map, stap)));
        if (eerste) {
          expect(lees(map, eerste), `${map}/${eerste}`).toMatch(
            /:::danger\[Alleen je eigen [a-z]+\]/,
          );
        }
      });
    });
  }
});

// Wat een leerling-doorloop van de route vond, vastgepind. Elk blok hieronder
// faalde op de tekst van daarvoor.
describe('de route Veiligheid sluit aan op het eigen project', () => {
  const route = sidebars.veiligheidSidebar as unknown as (string | Categorie)[];
  const reeksen = route
    .filter((c): c is Categorie => typeof c !== 'string' && c.type === 'category')
    .map((c) => c.items[0].split('/')[1]);
  const pythonBlokken = (tekst: string) =>
    [...tekst.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]);
  const alleLessen = (): string[] => {
    const uit: string[] = [];
    const loop = (map: string) => {
      for (const naam of readdirSync(map)) {
        const pad = join(map, naam);
        if (statSync(pad).isDirectory()) loop(pad);
        else if (naam.endsWith('.mdx')) uit.push(pad);
      }
    };
    loop(VEILIGHEID);
    return uit;
  };
  const relatief = (pad: string) => pad.slice(VEILIGHEID.length + 1);

  it('gereedschap heeft een sectie die zegt hoe je een map voor een reeks klaarzet', () => {
    // Elke reeks zei "maak een nieuwe map", maar nergens stond dat daar een
    // virtual environment en fastapi, sqlitedict en httpx in moeten.
    const tekst = readFileSync(join(VEILIGHEID, 'gereedschap.mdx'), 'utf8');
    expect(tekst).toContain('## Een map per reeks \\{#een-map-per-reeks}');
    expect(tekst).toContain('python -m pip install "fastapi[standard]" sqlitedict httpx');
  });

  for (const map of reeksen) {
    it(`${map}: de eerste les zegt in Waar je werkt hoe je de map klaarzet`, () => {
      const eerste = stappenVan(map)[0];
      const tekst = lees(map, eerste);
      const note = tekst.match(/:::note\[Waar je werkt\]([\s\S]*?)\n:::/)?.[1] ?? '';
      expect(note, `${map}/${eerste}`).toContain(
        '(site:fullstack/docs/veiligheid/gereedschap#een-map-per-reeks)',
      );
    });
  }

  it('een antwoord bij "In je eigen project" geeft geen nieuwe app', () => {
    // Het antwoord van Te veel verzoeken was een compleet main.py met een
    // eigen app = FastAPI() en een oud POST /gastenboek zonder sessie. Wie
    // dat overnam, gooide zijn project weg.
    const fout: string[] = [];
    for (const pad of alleLessen()) {
      const delen = readFileSync(pad, 'utf8').split(/^### /m).slice(1);
      for (const deel of delen.filter((d) => /^Opdracht \d+: Make - In je eigen project/.test(d))) {
        const antwoorden = [...deel.matchAll(/<summary>Antwoord<\/summary>([\s\S]*?)<\/details>/g)];
        const code = antwoorden.flatMap((a) => pythonBlokken(a[1]));
        if (code.some((b) => b.includes('app = FastAPI()'))) fout.push(relatief(pad));
      }
    }
    expect(fout).toEqual([]);
  });

  it('een POST /gastenboek van het eigen gastenboek houdt zijn sessie_id', () => {
    // Het eigen gastenboek heeft sinds Onthouden op de server een sessie_id.
    // Een antwoord dat de kop zonder die parameter liet zien, gaf na overnemen
    // een 500 (UnboundLocalError: sessie_id). Een reeks met een eigen
    // gastenboek in het startbestand (XSS) telt niet mee, behalve in zijn
    // eigen-project-les.
    const eigenServer = new Set(
      reeksen.filter((map) =>
        pythonBlokken(lees(map, stappenVan(map)[0])).some((b) =>
          b.includes('@app.post("/gastenboek")'),
        ),
      ),
    );
    const fout: string[] = [];
    for (const pad of alleLessen()) {
      const rel = relatief(pad);
      const [map, bestand] = rel.split('/');
      if (bestand && eigenServer.has(map) && bestand !== 'eigen-project.mdx') continue;
      for (const blok of pythonBlokken(readFileSync(pad, 'utf8'))) {
        if (blok.includes('@app.post("/gastenboek")') && !blok.includes('sessie_id')) {
          fout.push(rel);
        }
      }
    }
    expect(fout).toEqual([]);
  });

  it('elke term in de controlelijst staat in de les waar het punt naar linkt', () => {
    // De lijst noemde ge en le bij de les over Form, terwijl die pas in
    // Getallen en keuzes komen. Een term mag ook in een van de andere links
    // van hetzelfde punt staan.
    const ALLOWLIST: Record<string, string> = {};
    const tekst = readFileSync(join(VEILIGHEID, 'eigen-project.mdx'), 'utf8');
    const punten = tekst
      .split(/^- \[ \] /m)
      .slice(1)
      .map((p) => p.split(/\n\n/)[0]);
    expect(punten.length).toBeGreaterThan(10);
    const fout: string[] = [];
    for (const punt of punten) {
      // Een link is site:fullstack/docs/<pad>; het bestand staat op docs/<pad>.mdx.
      const doelen = [...punt.matchAll(/\]\(site:fullstack(\/docs\/[^)#]+)(?:#[^)]*)?\)/g)].map(
        (m) => fileURLToPath(new URL(`../..${m[1]}.mdx`, import.meta.url)),
      );
      expect(doelen.length, punt).toBeGreaterThan(0);
      const lessen = doelen.map((d) => readFileSync(d, 'utf8')).join('\n');
      for (const [, term] of punt.matchAll(/`([^`]+)`/g)) {
        if (term in ALLOWLIST) continue;
        if (!lessen.includes(term)) fout.push(`${term} (${punt.split('\n')[0]})`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('de controlelijst in Beveilig je eigen project volgt de route', () => {
    // De lijst noemde Te veel verzoeken nog als laatste nadat DoS naar voren
    // was geschoven. Elke sectie hoort bij de reeks van zijn eerste link.
    const tekst = readFileSync(join(VEILIGHEID, 'eigen-project.mdx'), 'utf8');
    const volgorde = tekst
      .split(/^## /m)
      .slice(1)
      .map((sectie) => sectie.match(/\]\(site:fullstack\/docs\/veiligheid\/([a-z-]+)\//)?.[1])
      .filter((map): map is string => map !== undefined)
      .map((map) => reeksen.indexOf(map));
    expect(volgorde.length).toBe(reeksen.length);
    expect(volgorde).toEqual([...volgorde].sort((a, b) => a - b));
  });

  it('de Veiligheid-items in de cheatsheet staan in de volgorde van de route', () => {
    const cheatsheet = readFileSync(
      fileURLToPath(new URL('../../docs/cheatsheet.md', import.meta.url)),
      'utf8',
    );
    const sectie = cheatsheet.split(/^## Veiligheid$/m)[1].split(/^## /m)[0];
    const volgorde = [...sectie.matchAll(/<details>[\s\S]*?<\/details>/g)].map((m) => {
      const reeks = m[0].match(/\(site:fullstack\/docs\/veiligheid\/([a-z]+)\//)?.[1] ?? '';
      expect(reeks, m[0].split('\n')[1]).not.toBe('');
      return reeksen.indexOf(reeks);
    });
    expect(volgorde.length).toBeGreaterThan(0);
    expect(volgorde).toEqual([...volgorde].sort((a, b) => a - b));
  });
});

// Uit de leerling-doorloop van de hele route Veiligheid (oktober 2026). Elk
// blok hieronder faalde op de tekst van daarvoor.
describe('verwijzingen en vaste vormen in de route Veiligheid', () => {
  const route = sidebars.veiligheidSidebar as unknown as (string | Categorie)[];
  const reeksen = route
    .filter((c): c is Categorie => typeof c !== 'string' && c.type === 'category')
    .map((c) => c.items[0].split('/')[1]);
  const nummer = (map: string, stap: string) =>
    lees(map, stap).match(/^sidebar_label: '(\d+)\./m)?.[1];

  it('een link "les N" binnen een reeks wijst naar de les met dat nummer', () => {
    // Toen Tekst uit de URL als les 3 in XSS kwam, zei les 2 nog "in de
    // volgende les gaat de lijst naar een template", terwijl dat les 4 werd.
    const fout: string[] = [];
    for (const map of reeksen) {
      for (const stap of stappenVan(map)) {
        const lesLink = new RegExp(
          `\\[les (\\d+)[^\\]]*\\]\\(site:fullstack/docs/veiligheid/${map}/([a-z-]+)\\)`,
          'g',
        );
        for (const m of lees(map, stap).matchAll(lesLink)) {
          const doel = nummer(map, m[2]);
          if (doel !== m[1]) fout.push(`${map}/${stap}: les ${m[1]} -> ${m[2]} (les ${doel})`);
        }
        if (/In de volgende les\b/.test(lees(map, stap))) {
          fout.push(`${map}/${stap}: "In de volgende les" zonder nummer`);
        }
      }
    }
    expect(fout).toEqual([]);
  });

  it('een verwijzing naar een latere reeks zegt dat die later komt', () => {
    // XSS in de praktijk verwees naar Cookies en Wie mag wat alsof de
    // leerling die al had gedaan. Sinds alle links de vorm
    // site:fullstack/docs/… hebben, telt ook een link die vroeger absoluut was;
    // "tot je de reeks … doet" zegt ook dat die nog komt.
    const zegtLater = /\blater\b|\btot je de reeks\b/;
    const fout: string[] = [];
    reeksen.forEach((map, i) => {
      for (const stap of stappenVan(map)) {
        const zinnen = lees(map, stap).split(/(?<=[.?])\s+(?=[A-Z])/);
        for (const zin of zinnen) {
          for (const m of zin.matchAll(/\]\(site:fullstack\/docs\/veiligheid\/([a-z-]+)\//g)) {
            const j = reeksen.indexOf(m[1]);
            if (j > i && !zegtLater.test(zin)) {
              fout.push(`${map}/${stap} -> ${m[1]}: ${zin.slice(0, 80)}`);
            }
          }
        }
      }
    });
    expect(fout).toEqual([]);
  });

  it('in Er gaat iets mis heeft elke fout een eigen kop', () => {
    // In Invoer les 1 en Te veel verzoeken les 5 stonden twee fouten onder één
    // kop, en een verwijzing hing bij de verkeerde.
    const fout: string[] = [];
    for (const map of reeksen) {
      for (const stap of stappenVan(map)) {
        const sectie = lees(map, stap)
          .split(/^## Er gaat iets mis\s*$/m)[1]
          ?.split(/^## /m)[0];
        if (!sectie) continue;
        const oorzaken = sectie.match(/\*\*Oorzaak:\*\*/g)?.length ?? 0;
        const koppen = sectie.match(/^### /gm)?.length ?? 0;
        if (oorzaken > 1 && koppen < oorzaken) fout.push(`${map}/${stap}: ${oorzaken} fouten`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('de controlelijst noemt wat de reeksen leren, en geen punt twee keer', () => {
    // samesite en check_needs_rehash ontbraken, terwijl de reeksen ze lieten
    // toepassen, en GET /sessies stond er twee keer in.
    const tekst = readFileSync(join(VEILIGHEID, 'eigen-project.mdx'), 'utf8');
    for (const term of [
      'docs_url',
      '.gitignore',
      'max_length',
      'strip()',
      'escape()',
      'textContent',
      '|safe',
      '@limiter.limit',
      '403',
      'httponly=True',
      'samesite="lax"',
      'delete_cookie',
      'ph.hash(wachtwoord)',
      'ph.verify',
      'check_needs_rehash',
    ]) {
      expect(tekst, term).toContain(term);
    }
    const punten = tekst.split(/^- \[ \] /m).slice(1);
    const endpoints = punten.flatMap((p) => [
      ...new Set([...p.matchAll(/`((?:GET|POST|DELETE) \/[a-z/{}]*)`/g)].map((m) => m[1])),
    ]);
    expect(endpoints.filter((e, i) => endpoints.indexOf(e) !== i)).toEqual([]);
  });

  it('de vaktermen van Wachtwoorden staan in de woordenlijst', () => {
    // De reeks maakte zes termen vet zonder ze in ## Woorden te zetten.
    const woorden = readFileSync(join(VEILIGHEID, 'index.mdx'), 'utf8').split('## Woorden')[1];
    for (const term of [
      'rainbow tables',
      'Argon2',
      'peper',
      'tweestapsverificatie',
      'AVG',
      'datalek',
    ]) {
      expect(woorden, term).toContain(term);
    }
  });
});

// Elke les is één stap met een succesmoment, net als in Online zetten: wat je
// ziet als het werkt (<Gelukt>, met een vinkje dat de Routekaart toont), en
// daarna één controlevraag die laat zien dat je snapt waarom. De opdrachtgever
// vond de stappen in Veiligheid te groot: een les eindigde met opdrachten,
// zonder moment waarop de leerling zag dat het gelukt was, en de eerste les
// van een reeks deed de map, het startbestand en de zwakheid tegelijk.
describe('elke les in Veiligheid is een kleine stap met een succesmoment', () => {
  const lessen = (sidebars.veiligheidSidebar as unknown as (string | Categorie)[])
    .flatMap((i) => (typeof i === 'string' ? [i] : i.items))
    .filter((id) => !/^veiligheid\/(index|eigen-project)$/.test(id) && !id.endsWith('/praktijk'));
  const tekstVan = (id: string) =>
    readFileSync(join(VEILIGHEID, `${id.slice('veiligheid/'.length)}.mdx`), 'utf8');

  it('elke les: één Gelukt-blok, daarna één controlevraag, en dan Er gaat iets mis', () => {
    const fout: string[] = [];
    for (const id of lessen) {
      const tekst = tekstVan(id);
      const mis = tekst.indexOf('\n## Er gaat iets mis\n');
      const gelukt = [...tekst.matchAll(/^<Gelukt>$/gm)];
      const vragen = [...tekst.matchAll(/<Voorspel soort="Controlevraag"/g)];
      if (mis === -1) fout.push(`${id}: Er gaat iets mis`);
      if (gelukt.length !== 1) fout.push(`${id}: ${gelukt.length} Gelukt-blokken`);
      if (vragen.length !== 1) fout.push(`${id}: ${vragen.length} controlevragen`);
      const g = gelukt[0]?.index ?? -1;
      const v = vragen[0]?.index ?? -1;
      if (!(g < v && v < mis))
        fout.push(`${id}: eerst Gelukt, dan de controlevraag, dan Er gaat iets mis`);
    }
    expect(fout).toEqual([]);
  });

  it('elke stap is klein: hooguit 450 woorden uitleg vóór Er gaat iets mis, tabellen meegeteld', () => {
    const fout: string[] = [];
    for (const id of lessen) {
      const kop = tekstVan(id).split('\n---\n').slice(1).join('\n---\n');
      const uitleg = kop
        .slice(0, kop.indexOf('\n## Er gaat iets mis\n'))
        .replace(/```[\s\S]*?```/g, '')
        .replace(/<Voorspel[\s\S]*?<\/Voorspel>/g, '')
        .replace(/<details>[\s\S]*?<\/details>/g, '')
        .replace(/<[^>]+>/g, '')
        // De kop van een stap is een label in de rij stappen, geen uitleg.
        .replace(/^### .*$/gm, '')
        .replace(/^\|(\s*:?-+:?\s*\|)+$/gm, '');
      const woorden = uitleg.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
      if (woorden > 450) fout.push(`${id}: ${woorden} woorden`);
    }
    expect(fout).toEqual([]);
  });

  const vragen = lessen.map((id) => ({
    id,
    vraag: tekstVan(id).match(/<Voorspel soort="Controlevraag" vraag="([^"]+)"/)?.[1] ?? '',
    uitleg: tekstVan(id).match(/<Voorspel soort="Controlevraag"[\s\S]*?<\/Voorspel>/)?.[0] ?? '',
  }));

  it('een controlevraag verklapt geen opdracht en leunt er niet op', () => {
    const fout = vragen.filter((v) => /opdracht \d/i.test(v.uitleg)).map((v) => v.id);
    expect(fout).toEqual([]);
  });

  it('geen twee stappen stellen (bijna) dezelfde controlevraag', () => {
    const woorden = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\d.]+/gu) ?? []);
    const fout: string[] = [];
    vragen.forEach((a, i) => {
      for (const b of vragen.slice(i + 1)) {
        const x = woorden(a.vraag);
        const y = woorden(b.vraag);
        if (!x.size || !y.size) continue;
        const samen = [...x].filter((w) => y.has(w)).length;
        if (samen / Math.min(x.size, y.size) > 0.7) fout.push(`${a.id} en ${b.id}`);
      }
    });
    expect(fout).toEqual([]);
  });
  // De review van november 2026 (vier leerling-doorlopen) vond dat een
  // controlevraag vaak de zin erboven terugvroeg, en dat het goede antwoord
  // te herkennen was aan zijn lengte. Een controlevraag toetst begrip: het
  // idee op een nieuw geval, niet de laatste alinea.
  const keuzes = (blok: string) =>
    [...blok.matchAll(/<Keuze( goed)?[^>]*>([\s\S]*?)<\/Keuze>/g)].map((m) => ({
      goed: Boolean(m[1]),
      tekst: m[2].replace(/`/g, '').trim(),
    }));

  it('het goede antwoord van een controlevraag staat niet letterlijk in de tekst ervoor', () => {
    const reeksen = (s: string) => {
      const w = s.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
      return new Set(w.slice(0, -5).map((_, i) => w.slice(i, i + 6).join(' ')));
    };
    const fout: string[] = [];
    for (const v of vragen) {
      const tekst = tekstVan(v.id);
      const ervoor = tekst
        .slice(0, tekst.indexOf('<Voorspel soort="Controlevraag"'))
        .replace(/<Voorspel[\s\S]*?<\/Voorspel>/g, '')
        .replace(/`/g, '');
      const proza = reeksen(ervoor);
      const goed = keuzes(v.uitleg).find((k) => k.goed);
      if (goed && [...reeksen(goed.tekst)].some((r) => proza.has(r))) fout.push(v.id);
    }
    expect(fout).toEqual([]);
  });

  it('het goede antwoord van een controlevraag valt niet op door zijn lengte', () => {
    const fout: string[] = [];
    for (const v of vragen) {
      const alle = keuzes(v.uitleg);
      const goed = alle.find((k) => k.goed);
      const fouteLengte = Math.max(...alle.filter((k) => !k.goed).map((k) => k.tekst.length));
      if (goed && goed.tekst.length > 1.4 * fouteLengte)
        fout.push(`${v.id}: ${goed.tekst.length} tegen ${fouteLengte}`);
    }
    expect(fout).toEqual([]);
  });

  // Een stap die een limiet op een endpoint zet, noemt wat er gebeurt zonder
  // request: Request: dan start de server niet. In Wachtwoorden stond dat voor
  // /wijzig alleen in een bijzin.
  it('een stap die een limiet op een endpoint zet, noemt de startfout zonder request', () => {
    const stand = (tekst: string) => {
      const i = tekst.indexOf('<summary>Zo ziet je `main.py` er nu uit</summary>');
      return i === -1 ? '' : (tekst.slice(i).match(/```python[^\n]*\n([\s\S]*?)```/)?.[1] ?? '');
    };
    const limieten = (c: string) => (c.match(/@limiter\.limit/g) ?? []).length;
    const fout: string[] = [];
    for (const map of zwakheden) {
      let vorige = '';
      for (const stap of stappenVan(map)) {
        const tekst = lees(map, stap);
        const nu = stand(tekst);
        if (!nu) continue;
        const mis = tekst.slice(tekst.indexOf('\n## Er gaat iets mis\n'));
        if (
          limieten(nu) > limieten(vorige) &&
          !mis.includes('No "request" or "websocket" argument')
        )
          fout.push(`${map}/${stap}`);
        vorige = nu;
      }
    }
    expect(fout).toEqual([]);
  });
});

describe('verwijzingen in en naar Veiligheid', () => {
  const alleDocs = (map: string): string[] =>
    readdirSync(map).flatMap((n) => {
      const pad = join(map, n);
      if (statSync(pad).isDirectory()) return alleDocs(pad);
      return /\.mdx?$/.test(n) ? [pad] : [];
    });
  const DOCS = join(VEILIGHEID, '..');

  it('een link met de naam van een reeks wijst naar de eerste les van die reeks', () => {
    // Drie links "Wachtwoorden veilig opslaan" kwamen uit op les 2, die begint
    // met "je server uit les 1".
    const fout: string[] = [];
    for (const pad of alleDocs(DOCS)) {
      const tekst = readFileSync(pad, 'utf8');
      for (const c of categorieen) {
        const naam = c.label.replace(/\s*\(.*\)$/, '');
        for (const m of tekst.matchAll(
          /\[([^\]]+)\]\(site:fullstack\/docs\/(veiligheid\/[^)#]+)/g,
        )) {
          if (m[1].replace(/\s*\(.*\)$/, '') === naam && m[2] !== c.items[0])
            fout.push(`${pad.slice(DOCS.length + 1)}: [${m[1]}] -> ${m[2]}`);
        }
      }
    }
    expect(fout).toEqual([]);
  });

  it('een linktekst noemt één les: "les 2 en 5" is twee links', () => {
    const fout: string[] = [];
    for (const pad of alleDocs(DOCS)) {
      for (const m of readFileSync(pad, 'utf8').matchAll(/\[[^\]]*\bles \d+ en \d+[^\]]*\]\(/g))
        fout.push(`${pad.slice(DOCS.length + 1)}: ${m[0]}`);
    }
    expect(fout).toEqual([]);
  });

  it('elke link in de tabel met statuscodes wijst naar een les die die code in de hoofdtekst heeft', () => {
    // De link bij 401 wees naar een les waar 401 alleen in een uitklapblok stond.
    const tekst = readFileSync(join(VEILIGHEID, 'index.mdx'), 'utf8');
    const tabel = tekst.split(/^## Statuscodes/m)[1].split(/^## /m)[0];
    const fout: string[] = [];
    for (const rij of tabel.split('\n').filter((r) => /^\| `\d{3}`/.test(r))) {
      const code = rij.match(/`(\d{3})`/)?.[1] ?? '';
      for (const [, doel] of rij.matchAll(/\]\(site:fullstack\/docs\/([^)#]+)/g)) {
        const bestand = join(DOCS, `${doel}.mdx`);
        const hoofd = readFileSync(bestand, 'utf8').replace(/<details>[\s\S]*?<\/details>/g, '');
        if (!hoofd.includes(code)) fout.push(`${code} -> ${doel}`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('elk invoerveld in een formulier van de route heeft een label of placeholder', () => {
    // Twee naamloze vakken: wie naam en bericht omdraaide, zag [hoi] 4 tekens.
    const fout: string[] = [];
    for (const pad of alleDocs(VEILIGHEID)) {
      for (const [, blok] of readFileSync(pad, 'utf8').matchAll(/```html[^\n]*\n([\s\S]*?)```/g)) {
        for (const [veld] of blok.matchAll(/<(input|textarea)\b[^>]*>/g)) {
          if (/type="(hidden|submit)"/.test(veld)) continue;
          const id = veld.match(/id="([^"]+)"/)?.[1];
          const label = id && blok.includes(`for="${id}"`);
          if (
            !veld.includes('placeholder=') &&
            !label &&
            !/<label>[^<]*$/.test(blok.slice(0, blok.indexOf(veld)))
          )
            fout.push(`${pad.slice(VEILIGHEID.length + 1)}: ${veld}`);
        }
      }
    }
    expect(fout).toEqual([]);
  });

  it('een stap in het diagram heet zoals de les waar hij naar wijst', () => {
    // De XSS-stap heette "De zwakheid", de les "Tekst of HTML?".
    const bron = readFileSync(
      new URL('../components/VerzoekCyclus/index.tsx', import.meta.url),
      'utf8',
    );
    const fout: string[] = [];
    for (const m of bron.matchAll(/to: '\/docs\/(veiligheid\/[^']+)',\s*les: '([^']+)'/g)) {
      const tekst = readFileSync(join(DOCS, `${m[1]}.mdx`), 'utf8');
      const label = tekst.match(/^sidebar_label: '(?:\d+\. )?(.+)'$/m)?.[1] ?? '';
      const titel = tekst.match(/^# (.+)$/m)?.[1] ?? '';
      if (m[2] !== label && !titel.includes(m[2])) fout.push(`${m[1]}: ${m[2]} / ${label}`);
    }
    expect(fout).toEqual([]);
  });
});

// Uit de doorloop als leerling van december 2026: het diagram en de naslag
// zeiden iets anders dan de lessen waar ze bij staan.
describe('het diagram en de naslag passen bij de lessen van Veiligheid', () => {
  const diagram = readFileSync(
    fileURLToPath(new URL('../components/VerzoekCyclus/index.tsx', import.meta.url)),
    'utf8',
  );
  const stappen = (naam: string) => diagram.split(`const ${naam}: Stap[] = [`)[1].split('];')[0];

  it('de reeks Wachtwoorden registreert met een script, niet met een formulier', () => {
    expect(lees('wachtwoorden', 'registreren')).toContain('registreer.py');
    expect(stappen('WACHTWOORDEN_STAPPEN')).not.toMatch(/formulier/);
  });

  it('het diagram van DoS staat in de les vóór headers_enabled en noemt het dus niet', () => {
    expect(lees('dos', 'limiet')).toContain('<VerzoekCyclus variant="dos" />');
    expect(lees('dos', 'limiet')).not.toContain('headers_enabled');
    expect(stappen('DOS_STAPPEN')).not.toContain('headers_enabled');
  });

  it('de naslag noemt de limiet op /registreer, zoals de les', () => {
    const cheatsheet = readFileSync(
      fileURLToPath(new URL('../../docs/cheatsheet.md', import.meta.url)),
      'utf8',
    );
    expect(lees('wachtwoorden', 'pogingen')).toMatch(/\/registreer/);
    expect(cheatsheet).toContain('Een limiet op `/registreer`, `/inloggen` en `/wijzig`');
  });

  it('de woordenlijst noemt een rainbow table een ingedikte lijst, zoals de les', () => {
    expect(lees('wachtwoorden', 'zout')).toMatch(/ingedikte/);
    expect(readFileSync(join(VEILIGHEID, 'index.mdx'), 'utf8')).toMatch(
      /\*rainbow tables\* \| een ingedikte vorm/,
    );
  });
});

// De review van PR #284 (december 2026, twee leerling-doorlopen en een op de
// code) vond nog dit, verspreid over de reeksen.
describe('Veiligheid na de review van december 2026', () => {
  const alleLessen = (map: string): string[] =>
    readdirSync(map).flatMap((naam) => {
      const pad = join(map, naam);
      if (statSync(pad).isDirectory()) return alleLessen(pad);
      return naam.endsWith('.mdx') ? [pad] : [];
    });
  const lessen = alleLessen(VEILIGHEID).map((pad) => ({
    id: pad.slice(VEILIGHEID.length + 1, -4),
    tekst: readFileSync(pad, 'utf8'),
  }));
  const misVan = (tekst: string) =>
    tekst.split('\n## Er gaat iets mis\n')[1]?.split('\n## ')[0] ?? '';

  it('de uitleg van een vraag zegt niet wat de leerling moet doen', () => {
    // "Verwijder het bericht daarom ook als Sara, in je browser" stond in de
    // uitleg van een controlevraag (toegang/eigen-project). Die uitleg zie je
    // pas na het goede antwoord: een opdracht hoort in de tekst of de opdracht.
    // "Haal je de hulp weg, dan …" is een voorwaarde, geen opdracht.
    const DOE =
      /^(Verwijder|Draai|Zet|Maak|Open|Start|Test|Schrijf|Kopieer|Kijk|Probeer|Stop|Typ|Voeg|Haal|Log|Gooi|Controleer|Klik|Vervang|Sla)\b/;
    const fout = lessen.flatMap(({ id, tekst }) =>
      [...tekst.matchAll(/<Uitleg>([\s\S]*?)<\/Uitleg>/g)].flatMap((m) =>
        m[1]
          .split(/(?<=[.?!:])\s+/)
          .map((z) => z.trim())
          .filter((z) => DOE.test(z) && !/, dan\b/.test(z))
          .map((z) => `${id}: ${z.slice(0, 60)}`),
      ),
    );
    expect(fout).toEqual([]);
  });

  it('een server die niet start: de oplossing zegt ook wat je doet als fastapi dev stopte', () => {
    // "Sla main.py op; fastapi dev start de server dan opnieuw" klopt alleen
    // als fastapi dev al draaide. Start je hem met een kapot main.py, dan
    // stopt hij (fastapi-cli 0.0.34, exit 1), en doet opslaan niets.
    const fout = lessen.flatMap(({ id, tekst }) =>
      misVan(tekst)
        .split(/\n(?=### )/)
        .filter((s) => /start niet/.test(s) && /```python/.test(s))
        .filter((s) => !s.includes('`fastapi dev main.py`'))
        .map((s) => `${id}: ${s.split('\n')[0]}`),
    );
    expect(fout).toEqual([]);
  });

  it('"Opdracht 1" midden in een zin heeft een kleine letter', () => {
    // "het botnet uit Opdracht 1" in dos-en-ddos.
    const fout = lessen.flatMap(({ id, tekst }) =>
      tekst
        .replace(/```[\s\S]*?```/g, '')
        .split('\n')
        .filter((r) => !r.startsWith('#') && /[a-zà-ÿ,] Opdracht \d/.test(r))
        .map((r) => `${id}: ${r.trim()}`),
    );
    expect(fout).toEqual([]);
  });

  it('de Engelse melding van Windows staat er zoals Windows hem schrijft', () => {
    // WinError 10048: "Only one usage of each socket address …".
    const fout = lessen.filter(({ tekst }) => /`only one usage/.test(tekst)).map(({ id }) => id);
    expect(fout).toEqual([]);
  });
});

describe('het diagram noemt de bezoeker zoals de les hem laat zijn', () => {
  const diagram = readFileSync(
    fileURLToPath(new URL('../components/VerzoekCyclus/index.tsx', import.meta.url)),
    'utf8',
  );

  it('een kolom met een script met httpx heet Bezoeker, niet Browser', () => {
    // "Browser: Je registreert. Een script stuurt naam en wachtwoord naar
    // /registreer." las een schermlezer in wachtwoorden; invoer en dos deden
    // hetzelfde.
    const fout: string[] = [];
    for (const m of diagram.matchAll(/const (\w+): Stap\[\] = \[([\s\S]*?)\n\];/g)) {
      const metScript = m[2]
        .split(/\n {2}\{/)
        .some(
          (stap) =>
            stap.includes("kant: 'browser'") && /(Een|Je) script (stuurt|slaat)|httpx/.test(stap),
        );
      if (!metScript) continue;
      const variant = diagram.match(new RegExp(`\\{\\s*stappen: ${m[1]},[^}]*\\}`))?.[0] ?? '';
      if (!variant.includes("links: 'Bezoeker'")) fout.push(m[1]);
    }
    expect(fout).toEqual([]);
    expect(diagram).toMatch(/<span className=\{styles\.kop\}>\{links\}<\/span>/);
    expect(diagram).toContain("stap.kant === 'browser' ? `${links}: `");
  });

  it('de zin boven het diagram van wachtwoorden zegt niet dat de browser registreert', () => {
    expect(lees('wachtwoorden', 'inloggen')).not.toMatch(/de browser ziet hem nooit/);
  });
});
