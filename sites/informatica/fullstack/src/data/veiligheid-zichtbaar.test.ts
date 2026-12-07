import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import sidebars from '../../sidebars';
import { schermenZonderBegin, scriptsZonderDraai } from './veiligheid-helpers';

// De reeks Wat je server laat zien gaat over twee gaten die geen aanval
// nodig hebben: FastAPI zet uit zichzelf al je endpoints op /docs en
// /openapi.json, ook een vergeten GET /sessies, en een zip of een push neemt
// gastenboek.db en sessies.db mee. Deze test pint de kern van de reeks vast:
// het vergeten endpoint staat in het startbestand en is weg in de stand van de
// verdediging, de handleiding gaat op alle drie de adressen uit, en de
// .gitignore slaat elke database over.

const DOCS = fileURLToPath(new URL('../../docs', import.meta.url));
const MAP = join(DOCS, 'veiligheid/zichtbaar');
const lees = (stap: string) => readFileSync(join(MAP, `${stap}.mdx`), 'utf8');
const blokken = (tekst: string, taal = 'python') =>
  [...tekst.matchAll(new RegExp(`\`\`\`${taal}[^\\n]*\\n([\\s\\S]*?)\`\`\``, 'g'))].map(
    (m) => m[1],
  );
const stand = (tekst: string) =>
  blokken(tekst.slice(tekst.indexOf('<summary>Zo ziet je `main.py` er nu uit')))[0] ?? '';

describe('Wat je server laat zien', () => {
  it('het startbestand heeft het vergeten GET /sessies uit Sessies', () => {
    const start = blokken(lees('startbestand')).find((b) => b.includes('app = FastAPI()')) ?? '';
    expect(start).toContain('@app.get("/sessies")');
    expect(start).toContain('return dict(sessies)');
  });

  it('de verdediging zet alle drie de adressen uit en haalt het endpoint weg', () => {
    const tekst = lees('uitzetten');
    const code = stand(tekst);
    expect(code).toContain('app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)');
    expect(code).not.toContain('/sessies');
    // Alleen uitzetten is verstoppen: de les laat zien dat /sessies dan nog
    // een 200 geeft, en daarna een 404.
    expect(tekst).toContain('/sessies 200');
    expect(tekst).toContain('/sessies 404');
    expect(tekst).toContain('<VerzoekCyclus variant="zichtbaar" />');
  });

  it('de .gitignore slaat elke database, .venv en __pycache__ over', () => {
    const gitignore = blokken(lees('gitignore'), '').find((b) => b.includes('*.db')) ?? '';
    expect(gitignore.trim().split('\n')).toEqual(['.venv/', '__pycache__/', '*.db']);
  });

  it('een les noemt geen netwerkadres van een ander als link', () => {
    // Na Laat het zien kan een klasgenoot bij /docs; de les zegt dat in
    // woorden, zonder een adres als 192.168.… dat een leerling zou proberen.
    for (const stap of ['handleiding', 'vergeten', 'uitzetten', 'bestanden', 'gitignore']) {
      expect(lees(stap), stap).not.toMatch(/\b(?:192\.168|10\.\d+|172\.\d+)\.\d+\.\d+/);
    }
  });

  it('een les die alle sessies print, noemt de sessie uit opdracht 2 van les 2', () => {
    // Execute op /docs in opdracht 2 van les 1 maakt een sessie op de naam van
    // de leerling. sessies.py en lees_sessies.py printen daarna drie regels,
    // niet de twee van Sara en Alex.
    for (const stap of ['vergeten', 'bestanden']) {
      expect(lees(stap), stap).toContain(
        'opdracht 2 van [les 2](site:fullstack/docs/veiligheid/zichtbaar/handleiding)',
      );
    }
  });

  it('Er gaat iets mis bij sessies.py zoekt het in de map van de server', () => {
    // twee.py en sessies.py praten via HTTP; in welke map het script staat,
    // maakt niet uit. Een lege lijst komt van de map waarin de server draait.
    const sectie =
      lees('vergeten')
        .split(/^## Er gaat iets mis\s*$/m)[1]
        ?.split(/^## /m)[0] ?? '';
    expect(sectie).not.toMatch(/`twee\.py`, in dezelfde map/);
    expect(sectie).toContain('via HTTP');
    expect(sectie).toContain('de map waarin je hem start');
  });

  it('de regel met set_cookie in het startbestand wijst naar Cookies afschermen', () => {
    // httponly en samesite staan in het startbestand, maar Sessies had alleen
    // max_age; de uitleg komt later, in de reeks Cookies afschermen.
    const tekst = lees('startbestand');
    const start = blokken(tekst).find((b) => b.includes('app = FastAPI()')) ?? '';
    const regel = start.split('\n').findIndex((r) => r.includes('set_cookie')) + 1;
    expect(regel).toBeGreaterThan(0);
    const uitleg = [...tekst.matchAll(/<Regel n=\{(\d+)\}(?: tot=\{(\d+)\})?>([\s\S]*?)<\/Regel>/g)]
      .filter((m) => Number(m[1]) <= regel && regel <= Number(m[2] ?? m[1]))
      .map((m) => m[3])
      .join('\n');
    expect(uitleg).toContain('httponly');
    expect(uitleg).toContain('](site:fullstack/docs/veiligheid/cookies/httponly');
  });

  it('een opdracht gebruikt geen Client die na het script niet meer bestaat', () => {
    // Een httpx.Client leeft zolang twee.py draait; daarna is Sara's cookie weg.
    expect(lees('bestanden')).not.toMatch(/`Client` uit `twee\.py`/);
  });

  it('een PowerShell-regel staat nooit in een bash-blok', () => {
    // $env:WEER_SLEUTEL stond in een ```bash-blok; wie macOS of Linux heeft,
    // krijgt dan een commando dat zijn shell niet kent.
    const fout: string[] = [];
    const lijst = (map: string): string[] =>
      readdirSync(map).flatMap((naam) => {
        const pad = join(map, naam);
        if (statSync(pad).isDirectory()) return lijst(pad);
        return /\.mdx?$/.test(naam) ? [pad] : [];
      });
    for (const pad of lijst(DOCS)) {
      for (const m of readFileSync(pad, 'utf8').matchAll(
        /```(?:bash|sh|shell|zsh)\b[^\n]*\n([\s\S]*?)```/g,
      )) {
        if (m[1].includes('$env:')) fout.push(relative(DOCS, pad));
      }
    }
    expect(fout).toEqual([]);
  });

  it('een git status-lijst met .venv/ zegt meteen wat Python 3.13 anders doet', () => {
    // Python 3.13 en nieuwer zet een eigen .gitignore in .venv, dus de
    // beloofde lijst met ?? .venv/ klopte voor de meeste leerlingen niet, en
    // de uitleg stond pas na de Gelukt (nagedraaid met python3.13 -m venv).
    const fout: string[] = [];
    for (const naam of readdirSync(MAP)) {
      const tekst = readFileSync(join(MAP, naam), 'utf8');
      for (const m of tekst.matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
        if (!/^\?\? \.venv\/$/m.test(m[1])) continue;
        const erna = tekst.slice((m.index ?? 0) + m[0].length);
        const alinea = erna.trimStart().split(/\n\n/)[0];
        if (!/Python 3\.13/.test(alinea)) fout.push(naam);
      }
    }
    expect(fout).toEqual([]);
  });

  it('opdracht 1 van de .gitignore-les gaat over een database in deze map', () => {
    // De opdracht noemde de gebruikers.db uit de reeks Wachtwoorden, maar die
    // staat in een andere map, zonder deze .gitignore.
    const tekst = lees('gitignore');
    const opdracht = tekst.slice(tekst.indexOf('### Opdracht 1'), tekst.indexOf('### Opdracht 2'));
    expect(opdracht).toContain('in deze map');
    expect(opdracht).not.toContain('reeks Wachtwoorden');
  });
});

// Een leerling-doorloop van december 2026 liep het gereedschap en deze reeks
// van begin tot eind door, en draaide elk script na. Wat hij vond, staat
// hieronder vast; de tests voor Invoer controleren staan in
// veiligheid-invoer.test.ts.
const VEILIGHEID = join(DOCS, 'veiligheid');
const require = createRequire(import.meta.url);
const GEDEELD = '../../../../../packages/shared/plugins';
const { mdxParser } = require(`${GEDEELD}/werkvormen.js`);
const parse = await mdxParser();
const LESSEN = [
  'gereedschap',
  'client',
  ...readdirSync(MAP).map((n) => `zichtbaar/${n.slice(0, -4)}`),
];
const leesLes = (id: string) => readFileSync(join(VEILIGHEID, `${id}.mdx`), 'utf8');
const sectie = (tekst: string, kop: string) =>
  tekst.split(new RegExp(`^${kop}\\s*$`, 'm'))[1]?.split(/^## /m)[0] ?? '';

describe('het gereedschap en Wat je server laat zien, na de doorloop', () => {
  it.each(LESSEN)('%s: elk script krijgt een zin met python <script>', (id) => {
    expect(scriptsZonderDraai(leesLes(id))).toEqual([]);
  });

  it.each(LESSEN)('%s: geen scherm begint met Uitvoer of met het Gelukt-blok', (id) => {
    expect(schermenZonderBegin(leesLes(id), parse)).toEqual([]);
  });

  it('de eerste les zegt wat te doen als de oefenserver poort 8000 nog bezet', () => {
    // De leerling opent voor een reeks een nieuw venster van VS Code, en de
    // oefenserver draait in het oude door. De nieuwe server start dan niet, en
    // /berichten geeft {"detail":"Not Found"} van de oefenserver.
    const mis = sectie(lees('startbestand'), '## Er gaat iets mis');
    expect(mis).toContain('### Address already in use');
    expect(mis).toContain('[WinError 10048]');
    expect(mis).toContain('{"detail":"Not Found"}');
    expect(mis).toContain('Ctrl+C');
    expect(mis).toContain('oefenserver');
    // En de les met de oefenserver zegt dat je hem stopt.
    expect(leesLes('client')).toMatch(/Stop hem met Ctrl\+C/);
  });

  it('een nieuwe naam uit FastAPI of httpx wordt uitgelegd waar hij voor het eerst staat', () => {
    // JSONResponse stond in client en het startbestand zonder dat iets zei
    // waarom het geen dictionary is, en antwoord.text was nieuw in paden.
    const NAMEN: [string, RegExp, RegExp][] = [
      ['JSONResponse', /JSONResponse/, /`JSONResponse`/],
      ['.text', /\.text\b/, /`(?:antwoord)?\.text`/],
      ['cookies=', /cookies=/, /`cookies`/],
      ['base_url', /base_url=/, /`base_url`/],
    ];
    type Item = string | { items: Item[] };
    const plat = (items: Item[]): string[] =>
      items.flatMap((i) => (typeof i === 'string' ? [i] : plat(i.items)));
    const route = plat(sidebars.veiligheidSidebar as unknown as Item[]);
    const fout: string[] = [];
    for (const [naam, inCode, inTekst] of NAMEN) {
      const id = route.find((r) =>
        blokken(readFileSync(join(DOCS, `${r}.mdx`), 'utf8')).some((b) => inCode.test(b)),
      );
      if (!id) {
        fout.push(`${naam}: nergens gebruikt`);
        continue;
      }
      const tekst = readFileSync(join(DOCS, `${id}.mdx`), 'utf8').replace(/```[\s\S]*?```/g, '');
      if (!inTekst.test(tekst)) fout.push(`${naam}: niet uitgelegd in ${id}`);
    }
    expect(fout).toEqual([]);
  });

  it('elke statuscode uit het gereedschap en deze reeks staat in de tabel op de startpagina', () => {
    // gereedschap belooft dat de andere codes op de startpagina staan; 405
    // ontbrak.
    const tabel = sectie(readFileSync(join(VEILIGHEID, 'index.mdx'), 'utf8'), '## Statuscodes');
    const inTabel = new Set([...tabel.matchAll(/^\| `(\d{3})`/gm)].map((m) => m[1]));
    const fout = new Set<string>();
    for (const id of [
      ...LESSEN,
      ...readdirSync(join(VEILIGHEID, 'invoer')).map((n) => `invoer/${n.slice(0, -4)}`),
    ])
      for (const [, code] of leesLes(id).matchAll(/`([1-5]\d{2})`/g))
        if (!inTabel.has(code)) fout.add(`${id}: ${code}`);
    expect([...fout]).toEqual([]);
  });

  it('een controlelijst voor git ziet ook een database die al vastgelegd is', () => {
    // git status --short noemt een vastgelegde database niet zolang hij niet
    // verandert; git ls-files wel.
    const tekst = lees('gitignore');
    const make = tekst.slice(tekst.indexOf('### Opdracht 2: Make - In je eigen project'));
    expect(make).toContain('git ls-files "*.db"');
    expect(make).not.toContain('`git status --short` noemt geen `.db`-bestand');
    expect(sectie(tekst, '## Er gaat iets mis')).toContain('git ls-files "*.db"');
  });

  it('de opdrachten van uitzetten passen bij de stand, en zeggen zelf wat je terugzet', () => {
    // /sessies is al weg als de opdrachten komen, en wie ze doet, heeft daarna
    // een FastAPI() met maar één instelling.
    const tekst = lees('uitzetten');
    const opdrachten = sectie(tekst, '## Opdrachten').split(/^### /m).slice(1);
    expect(opdrachten.length).toBeGreaterThanOrEqual(2);
    for (const opdracht of opdrachten.slice(0, 2)) {
      const vraag = opdracht.split('<details>')[0];
      expect(vraag).not.toMatch(/`\/sessies` nog in je `main\.py`/);
      expect(vraag).toMatch(/[Zz]et de regel daarna terug/);
    }
    expect(opdrachten[0]).toContain('/sessies 404');
  });

  it('wat sessies.py bij jou meer print, staat in het Gelukt-blok', () => {
    const tekst = lees('vergeten');
    const gelukt = tekst.slice(tekst.indexOf('<Gelukt>'), tekst.indexOf('</Gelukt>'));
    expect(gelukt).toContain('opdracht 2 van [les 2]');
  });

  it('de controlevraag over een gelekt sessie-id vraagt niet terug wat sessies.py deed', () => {
    // sessies.py stuurde het id van een ander al als cookie naar /ik; de vraag
    // gaat over een id dat lekte voordat /sessies weg was.
    const vraag =
      lees('vergeten').match(/<Voorspel soort="Controlevraag" vraag="([^"]+)"/)?.[1] ?? '';
    expect(vraag).toMatch(/weg/);
  });

  it('het startbestand wijst naar een regel met zijn tekst, niet met een nummer van een ander tabblad', () => {
    const tekst = lees('startbestand');
    expect(sectie(tekst, '## Opdrachten')).not.toMatch(/regel \d+ en \d+/);
  });
});

// De hulpfuncties uit veiligheid-helpers.ts, op een les die alleen de fout
// heeft. Een code-review vond dat scriptsZonderDraai zonder einde de hele rest
// van de les meenam, en een naam met een streepje oversloeg; en dat een scherm
// dat met het diagram opent, als een scherm met het Gelukt-blok telde.
describe('de hulpfuncties van de tests in Veiligheid', () => {
  const script = (naam: string) => `{/* bestand: ${naam} */}\n\n\`\`\`python\nprint(1)\n\`\`\`\n`;

  it('een script met een streepje in zijn naam telt mee', () => {
    expect(scriptsZonderDraai(`${script('mijn-script.py')}\nUitvoer:\n`)).toEqual([
      'mijn-script.py',
    ]);
  });

  it('een zin onder een volgende kop telt niet voor het script ervoor', () => {
    const les = `${script('x.py')}\n## Er gaat iets mis\n\nDraai \`python x.py\` opnieuw.\n`;
    expect(scriptsZonderDraai(les)).toEqual(['x.py']);
  });

  it('python3 telt ook, en een andere naam niet', () => {
    expect(scriptsZonderDraai(`${script('x.py')}\nDraai \`python3 x.py\`.\n\nUitvoer:\n`)).toEqual(
      [],
    );
    expect(scriptsZonderDraai(`${script('x.py')}\nDraai \`python x.pyc\`.\n\nUitvoer:\n`)).toEqual([
      'x.py',
    ]);
  });

  it('alleen Uitvoer of het Gelukt-blok vooraan is een fout, niet het diagram', () => {
    const les = [
      '# Les',
      '## Eerst',
      'Tekst.',
      '## Diagram',
      '<VerzoekCyclus variant="toegang" />',
      'Uitleg bij het diagram.',
      '## Gelukt',
      '<Gelukt>\n\nHet werkt.\n\n</Gelukt>',
    ].join('\n\n');
    expect(schermenZonderBegin(les, parse)).toEqual(['Gelukt']);
  });
});

describe('Wat je server laat zien, na de review van december 2026', () => {
  it('de eerste les zegt in de hoofdtekst dat je de oefenserver stopt', () => {
    // Dat stond alleen in het uitklapblok met main.py van client, dus in het
    // tabblad main.py: wie dat niet opende, kreeg Address already in use.
    const note = lees('startbestand').split(':::note[Waar je werkt]')[1]?.split(':::')[0] ?? '';
    expect(note).toMatch(/oefenserver/);
    expect(note).toMatch(/Ctrl\+C/);
    expect(note).toContain('](site:fullstack/docs/veiligheid/client)');
  });
});
