import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import sidebars from '../../sidebars';

// Bevindingen uit een leerling-doorloop van de reeksen HTML van een bezoeker
// (xss) en Wie mag wat (toegang), elk vastgepind:
//
// - De scripts in Wie mag wat maakten de namenlijst met een list
//   comprehension. De Python-cursus behandelt die niet, dus een leerling las
//   een regel die hij niet kon volgen. Een for-lus met append doet hetzelfde.
// - De Content-Security-Policy in XSS: in de praktijk zette `script-src 'self'`
//   de tip `hx-on::after-request="this.reset()"` uit het htmx-overzicht stil
//   uit (velden bleven gevuld, alleen een EvalError in de Console). De uitleg
//   moet hx-on noemen.
// - In je eigen project noemde GET /sessies uit Sessies opdracht 3 niet,
//   terwijl dat endpoint elk sessie-id weggeeft en daarmee elke 403 omzeilt.
// - De praktijk zei "In Detailpagina vraag je berichten op met een nummer";
//   dat deed alleen wie opdracht 5 maakte.

const VEILIGHEID = fileURLToPath(new URL('../../docs/veiligheid', import.meta.url));

function bestanden(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) return bestanden(pad);
    return /\.mdx?$/.test(naam) ? [pad] : [];
  });
}

// Met de witruimte samengevouwen, zodat een zin over twee regels ook telt.
const lees = (pad: string) => readFileSync(join(VEILIGHEID, pad), 'utf8').replace(/\s+/g, ' ');

// Een list comprehension die wel mag, met de reden erbij. Sleutel: het pad
// onder docs/veiligheid plus de regel zelf, zonder inspringing.
const TOEGESTAAN: Record<string, string> = {};

// Een `[` en daarna op dezelfde regel `for … in`. Niet `[^\]]`, want
// `[bericht["naam"] for …` heeft zelf een `]` vóór de `for`.
const COMPREHENSION = /\[[^\n]*\sfor\s+[\w, ]+\s+in\s/;

describe('Python-blokken in de veiligheidsroute', () => {
  const regels = bestanden(VEILIGHEID).flatMap((pad) =>
    [...readFileSync(pad, 'utf8').matchAll(/```python[^\n]*\n([\s\S]*?)```/g)].flatMap((m) =>
      m[1].split('\n').map((regel) => ({ bestand: relative(VEILIGHEID, pad), regel })),
    ),
  );

  it('vindt de blokken', () => {
    expect(regels.length).toBeGreaterThan(500);
  });

  it('gebruiken geen list comprehension (de Python-cursus behandelt die niet)', () => {
    const fout = regels
      .filter(({ regel }) => COMPREHENSION.test(regel))
      .map(({ bestand, regel }) => `${bestand}: ${regel.trim()}`)
      .filter((sleutel) => !(sleutel in TOEGESTAAN));
    expect(fout).toEqual([]);
  });

  it('hebben geen return-annotatie (de cursus gebruikt nergens `) ->`)', () => {
    // cookies/uitloggen.mdx had `def sessie_ophalen(sessie_id: str) -> dict:`.
    // Een pijl na de parameters komt in de Python-cursus en hier nergens voor.
    const fout = regels
      .filter(({ regel }) => /\)\s*->/.test(regel))
      .map(({ bestand, regel }) => `${bestand}: ${regel.trim()}`);
    expect(fout).toEqual([]);
  });

  it('elke uitzondering bestaat nog', () => {
    const gevonden = new Set(regels.map(({ bestand, regel }) => `${bestand}: ${regel.trim()}`));
    for (const sleutel of Object.keys(TOEGESTAAN))
      expect(gevonden.has(sleutel), sleutel).toBe(true);
  });
});

describe('XSS in de praktijk: Content-Security-Policy', () => {
  it('zegt dat hx-on-attributen dan niet meer werken, en wat je dan doet', () => {
    const tekst = lees('xss/praktijk.mdx');
    const blok = tekst.slice(tekst.indexOf('Content-Security-Policy</summary>'));
    const csp = blok.slice(0, blok.indexOf('</details>'));
    expect(csp).toContain('hx-on');
    expect(csp).toMatch(/\.js/);
  });
});

describe('Wie mag wat', () => {
  type Categorie = { type: string; items: string[] };
  const stappen = (
    (sidebars.veiligheidSidebar as unknown as (string | Categorie)[]).find(
      (c): c is Categorie => typeof c !== 'string' && c.items[0]?.startsWith('veiligheid/toegang/'),
    )?.items ?? []
  ).map((id) => id.slice('veiligheid/toegang/'.length));

  it('na de controle met 403 geeft geen blok een 404 voor een bericht', () => {
    // Les 3 (controle.mdx, opdracht 2) legt uit waarom een onbekende sleutel
    // ook 403 krijgt: één voorwaarde vóór de del. Het antwoord in In je eigen
    // project zette toch eerst een 404 en dan de 403.
    expect(stappen).toContain('controle');
    const fout = stappen.slice(stappen.indexOf('controle')).flatMap((stap) =>
      [
        ...readFileSync(join(VEILIGHEID, 'toegang', `${stap}.mdx`), 'utf8').matchAll(
          /```python[^\n]*\n([\s\S]*?)```/g,
        ),
      ]
        .map((m) => m[1])
        .filter((code) => code.includes('status_code=404'))
        .map(() => stap),
    );
    expect(fout).toEqual([]);
  });

  it('Controleer op wat de server weet toont de uitvoer met het stuk van Sara uit les 3', () => {
    // De beloofde uitvoer ging uit van het script zonder opdracht 1 van les 2.
    // Met dat stuk krijgt ook Sara 403: de foute controle blokkeert de eigenaar.
    const tekst = lees('toegang/server-weet.mdx');
    expect(tekst).toContain('](site:fullstack/docs/veiligheid/toegang/controle#test-opnieuw)');
    expect(tekst).toContain('Sara verwijdert haar eigen bericht: 403');
  });

  it('Alles wissen doet niet alsof Alex hem al had, en zegt wat een bezoeker zonder sessie krijgt', () => {
    const tekst = lees('toegang/elk-endpoint.mdx');
    expect(tekst).not.toContain('Alex wist daarmee alsnog');
    expect(tekst).not.toContain('en wist dus niets');
    expect(lees('toegang/praktijk.mdx')).toMatch(/Alles wissen.{0,60}is de uitzondering/);
  });

  it('in je eigen project noemt GET /sessies uit Sessies', () => {
    expect(lees('toegang/eigen-project.mdx')).toContain('`GET /sessies`');
  });

  it('de praktijk doet niet alsof elke leerling berichten per nummer opvraagt', () => {
    expect(lees('toegang/praktijk.mdx')).not.toContain('met een nummer');
  });

  // Uit de leerling-doorloop van november 2026 (PR #169).
  describe('in je eigen project', () => {
    const tekst = readFileSync(join(VEILIGHEID, 'toegang/eigen-project.mdx'), 'utf8');
    const hoofdtekst = tekst.slice(0, tekst.indexOf('<Gelukt>'));
    const mis = tekst.split('\n## Er gaat iets mis\n')[1]?.split('\n## ')[0] ?? '';

    it('test het endpoint van de knop, ook met het htmx-recept', () => {
      // Het script testte alleen POST /verwijderen en liet de sleutel uit het
      // verborgen veld halen. Het htmx-recept vervangt dat veld door een knop
      // met hx-delete: de leerling vond het veld niet, en kreeg een 403 terwijl
      // DELETE /bericht/{sleutel} nog 200 gaf (nagedraaid).
      expect(hoofdtekst).toContain('`POST /verwijderen`');
      expect(hoofdtekst).toContain('`DELETE /bericht/{sleutel}`');
      expect(hoofdtekst).toContain('alex.delete(f"/bericht/{sleutel}")');
      expect(hoofdtekst).not.toContain('name="sleutel"');
      expect(mis).toMatch(/### DELETE \/bericht: 200/);
    });

    it('elk wachtwoord in een script voor het eigen project heeft minstens 8 tekens', () => {
      // Opdracht 4 van Registreren weigert een wachtwoord korter dan 8 tekens.
      // Met maan456 gaf registreren 400 en inloggen 401, en de les noemde als
      // oorzaak dat Alex al bestond.
      const wachtwoorden = [...tekst.matchAll(/"wachtwoord": "([^"]*)"/g)].map((m) => m[1]);
      expect(wachtwoorden.length).toBeGreaterThan(0);
      for (const w of wachtwoorden) expect(w.length, w).toBeGreaterThanOrEqual(8);
      expect(mis).toMatch(/### Registreren: 400/);
    });

    it('zegt wat een 303 betekent als de sleutel niet bestaat', () => {
      // Een beschermd POST /verwijderen geeft bij een onbekende sleutel ook
      // 303, en Er gaat iets mis zei dan "nog geen controle".
      expect(hoofdtekst).toContain('alex.get(f"/bericht/{sleutel}")');
      expect(mis).toMatch(/### Bestaat: 404/);
    });
  });

  it('een knop is geen slot erkent opdracht 5 van Sessies', () => {
    const tekst = lees('toegang/zwakheid.mdx');
    expect(tekst).toContain(
      '](site:fullstack/docs/FastAPI/onthouden/sessies#opdracht-5-make---echt-afschermen)',
    );
    // Een tweede run gaf ['Alex', 'Alex']; de fout heette "Meer namen".
    expect(tekst).toContain("['Alex', 'Alex']");
  });

  it('de controle met 403 zegt niet dat Alex zo niets over sleutels leert', () => {
    // /berichten geeft elke sleutel; les 2 en les 4 zeggen dat ook.
    const tekst = lees('toegang/controle.mdx');
    expect(tekst).not.toContain('Zo leert Alex niets over sleutels');
    expect(tekst).toContain("['Alex', 'Sara', 'Alex']");
  });
});

// Issue #126: het gastenboek kreeg accounts in de basis, en Sessies logt je
// één keer in. Wie mag wat ging nog uit van een sessie die begon bij je eerste
// bericht, met een lijst sleutels erin, en een naam die de bezoeker in het
// formulier typte. Cookies afschermen bouwt op die server voort, en
// Wachtwoorden introduceerde /registreer en /inloggen alsof ze nieuw waren.
// Nu sluiten de drie reeksen aan op de accounts: de naam bij een bericht komt
// uit de sessie, en de eigenaar is wie onder die naam inlogde.
describe('Veiligheid sluit aan op de accounts uit de basis', () => {
  const python = (pad: string) =>
    [
      ...readFileSync(join(VEILIGHEID, pad), 'utf8').matchAll(/```python[^\n]*\n([\s\S]*?)```/g),
    ].map((m) => m[1]);
  const reeks = (map: string) =>
    bestanden(join(VEILIGHEID, map)).map((pad) => relative(VEILIGHEID, pad));

  it('de server van Wie mag wat heeft registreren en inloggen, en de naam komt uit de sessie', () => {
    const start = python('toegang/zwakheid.mdx').find((b) => b.includes('app = FastAPI()')) ?? '';
    expect(start).toContain('@app.post("/registreer")');
    expect(start).toContain('@app.post("/inloggen")');
    const plaatsen = start.slice(start.indexOf('@app.post("/bericht")'));
    expect(plaatsen).not.toContain('naam: str = Form(');
    expect(plaatsen).toContain('{"naam": mijn["naam"]');
  });

  it('een sessie heeft geen lijst met berichten meer, in de cursus en de cheatsheet', () => {
    // Wat je server laat zien houdt bewust zijn eigen kleine gastenboek, zonder
    // accounts, met een sessie die begint bij het eerste bericht; de les zegt
    // dat erbij. Alle andere plekken gaan uit van de sessie uit Sessies.
    const DOCS = join(VEILIGHEID, '..');
    const fout = bestanden(DOCS)
      .filter((pad) => !relative(DOCS, pad).startsWith('veiligheid/zichtbaar/'))
      .filter((pad) => /mijn\["berichten"\]|mijn\.get\("berichten"/.test(readFileSync(pad, 'utf8')))
      .map((pad) => relative(DOCS, pad));
    expect(fout).toEqual([]);
  });

  it('elk script in Wie mag wat en Cookies dat een bericht plaatst, logt eerst in', () => {
    const fout = [...reeks('toegang'), ...reeks('cookies')].flatMap((pad) =>
      python(pad)
        .filter((b) => b.startsWith('import httpx') && b.includes('.post("/bericht"'))
        // dief.py in cookies/zwakheid logt bewust niet in: het gebruikt een
        // gekopieerd sessie-id.
        .filter((b) => !b.includes('cookies={"sessie_id"'))
        .filter(
          (b) =>
            b.indexOf('/inloggen') === -1 || b.indexOf('/inloggen') > b.indexOf('.post("/bericht"'),
        )
        .map(() => pad),
    );
    expect(fout).toEqual([]);
  });

  it('de controle met 403 vergelijkt de naam bij het bericht met de naam in de sessie', () => {
    const code = python('toegang/controle.mdx')[0];
    expect(code).toContain('bericht["naam"] != mijn.get("naam")');
    expect(code).toContain('status_code=403');
  });

  it('Controleer op wat de server weet: fout met een naam van de bezoeker, goed met de sessie', () => {
    // De les zei "het verschil zit in één regel" en toonde alleen de if. Maar
    // de tijdelijke versie mist ook de parameter sessie_id en het with-blok:
    // wie alleen de if terugzette, kreeg bij elke DELETE een 500 met
    // NameError: name 'mijn' is not defined (nagedraaid), en nam die kapotte
    // server mee naar Cookies afschermen.
    const tekst = readFileSync(join(VEILIGHEID, 'toegang/server-weet.mdx'), 'utf8');
    const code = python('toegang/server-weet.mdx').join('\n');
    expect(code).toContain('async def bericht_verwijderen(sleutel: str, naam: str = ""):');
    const terug = tekst.slice(tekst.indexOf('## Zet de goede controle terug')).split('\n## ')[0];
    const goed = [...terug.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n');
    expect(goed).toContain(
      'async def bericht_verwijderen(sleutel: str, sessie_id: str = Cookie(default="")):',
    );
    expect(goed).toContain('mijn = sessies.get(sessie_id, {})');
    expect(goed).toContain('!= mijn.get("naam"):');
    expect(terug).not.toMatch(/in één regel/);
    const mis = tekst.split('\n## Er gaat iets mis\n')[1]?.split('\n## ')[0] ?? '';
    expect(mis).toContain("### NameError: name 'mijn' is not defined");
  });

  it('in Cookies afschermen zet alleen /inloggen de sessie-cookie', () => {
    const fout = reeks('cookies').flatMap((pad) =>
      python(pad)
        .flatMap((b) => b.split(/\n(?=@app\.)/))
        .filter((stuk) => stuk.includes('key="sessie_id"') && stuk.includes('set_cookie'))
        .filter((stuk) => stuk.startsWith('@app.') && !stuk.startsWith('@app.post("/inloggen")'))
        .map((stuk) => `${pad}: ${stuk.split('\n')[0]}`),
    );
    expect(fout).toEqual([]);
  });

  it('Wachtwoorden begint bij de accounts uit de basis', () => {
    const tekst = lees('wachtwoorden/startbestand.mdx');
    const intro = tekst.slice(0, tekst.indexOf('<CodeUitleg>'));
    expect(intro).toContain('](site:fullstack/docs/FastAPI/accounts/registreren)');
    expect(intro).toContain('](site:fullstack/docs/FastAPI/accounts/inloggen)');
  });

  it('In je eigen project zet Argon2 op het inloggen van het gastenboek, en zegt wat een oud wachtwoord doet', () => {
    const tekst = lees('wachtwoorden/pogingen.mdx');
    const opdracht = tekst.slice(tekst.indexOf('### Opdracht 3: Make - In je eigen project'));
    expect(opdracht).toContain('](site:fullstack/docs/FastAPI/accounts/registreren)');
    expect(opdracht).toContain('gebruikers.get(naam, NEP)');
    expect(opdracht).toContain('InvalidHashError');
  });

  it('de statuscodes op de startpagina noemen 401', () => {
    expect(lees('index.mdx')).toMatch(/\| `401` \|/);
  });
});

// Uit de leerling-doorloop van december 2026. Alle beloofde uitvoer klopte; de
// bevindingen gingen over wat op een ander scherm of in een opdracht staat.
describe('Wie mag wat, doorloop van december 2026', () => {
  const tekstVan = (stap: string) =>
    readFileSync(join(VEILIGHEID, 'toegang', `${stap}.mdx`), 'utf8');
  const misVan = (tekst: string) =>
    tekst.split('\n## Er gaat iets mis\n')[1]?.split('\n## ')[0] ?? '';
  const stappenToegang = (
    (sidebars.veiligheidSidebar as unknown as (string | { items: string[] })[]).find(
      (c): c is { items: string[] } =>
        typeof c !== 'string' && c.items[0]?.startsWith('veiligheid/toegang/'),
    )?.items ?? []
  ).map((id) => id.slice('veiligheid/toegang/'.length));

  it('in je eigen project noemt de server van de reeks die nog op poort 8000 draait', () => {
    // Draaide de server van de reeks nog, dan startte het eigen project niet,
    // en praatte test_eigen.py met de server van de reeks: Registreren: 200,
    // Bestaat: 405, POST /verwijderen: 404 en DELETE /bericht: 403 (nagedraaid).
    // Die 403 is wat het groene blok belooft, terwijl het eigen endpoint nooit
    // getest was.
    const mis = misVan(tekstVan('eigen-project'));
    expect(mis).toMatch(/### 405 bij Bestaat/);
    const blok = mis.slice(mis.indexOf('### 405 bij Bestaat')).split('\n### ')[0];
    expect(blok).toContain('[WinError 10048]');
    expect(blok).toMatch(/Ctrl\+C/);
  });

  it('de fout van de server van de reeks herken je aan wat altijd gelijk is', () => {
    // Wie net klaar is met de reeks, heeft Alex al in gebruikers.db (met
    // maan456). test_eigen.py stuurt maan4567, en de server van de reeks
    // geeft dan Registreren: 400 en Inloggen: 401, niet 200 en 200
    // (nagedraaid met draai.py tot en met elk-endpoint). Bestaat: 405 en
    // POST /verwijderen: 404 zijn er in beide gevallen.
    const mis = misVan(tekstVan('eigen-project'));
    const kop = mis.match(/^### (.*)$/m)?.[1] ?? '';
    expect(kop, 'de eerste fout heet naar wat altijd gelijk is').toBe('405 bij Bestaat');
    const blok = mis.slice(mis.indexOf('### 405 bij Bestaat')).split('\n### ')[0];
    const symptoom = blok.split('**Oorzaak:**')[0];
    expect(symptoom).toContain('`POST /verwijderen: 404`');
    expect(symptoom).toMatch(/`200`/);
    expect(symptoom).toMatch(/`400` en `401`/);
    // En wie bij 400 en 401 begint te zoeken, komt ook daar terecht.
    const fout400 = mis.slice(mis.indexOf('### Registreren: 400')).split('\n### ')[0];
    expect(fout400).toContain('`Bestaat: 405`');
    expect(fout400).toContain('](#405-bij-bestaat)');
  });

  it('de eerste les met een server noemt de bezette poort in de vorm van fastapi dev', () => {
    const mis = misVan(tekstVan(stappenToegang[0]));
    expect(mis).toContain('### Address already in use');
    expect(mis).toContain('[WinError 10048]');
  });

  it('de controlevraag van in je eigen project vraagt iets anders dan die van elk endpoint apart', () => {
    // Beide vroegen "een controle beschermt alleen zijn eigen endpoint", met
    // /wijzig en /bewerken. In het eigen project gaat het nu om de eigenaar:
    // een controle die iedereen weigert, geeft Alex ook 403.
    const vraag = (stap: string) =>
      tekstVan(stap).match(/<Voorspel soort="Controlevraag" vraag="([^"]*)"/)?.[1] ?? '';
    expect(vraag('elk-endpoint')).toMatch(/wijzig/);
    expect(vraag('eigen-project')).not.toMatch(/bewerken|wijzig/);
    expect(tekstVan('eigen-project')).toMatch(/<Keuze goed[^>]*>Of Sara/);
  });

  it('een opdracht vraagt niet nog eens wat een eerdere opdracht of de praktijk al vroeg', () => {
    // "Waarom helpt een lange sleutel niet?" stond als opdracht in les 2 en
    // les 4, en het antwoord ook in de praktijk.
    const titels = stappenToegang.flatMap((stap) =>
      [...tekstVan(stap).matchAll(/^### Opdracht \d+: [^\n]*/gm)].map((m) => `${stap}: ${m[0]}`),
    );
    expect(titels.filter((t) => /lange sleutel/i.test(t))).toEqual([]);
  });

  it('een controlevraag gebruikt een beeld dat het gastenboek heeft', () => {
    // "Je zet in app.js een controle": de knop Verwijderen is een htmx-knop of
    // een formulier, en de server van de reeks heeft geen pagina.
    expect(tekstVan('zwakheid')).not.toContain('app.js');
    // De afleider "Een 422" kon de leerling alleen uitsluiten als hij wist dat
    // FastAPI een veld zonder parameter overslaat, en dat leerde hij nergens.
    expect(tekstVan('gastenboek')).not.toMatch(/<Keuze[^>]*>Een 422/);
  });

  it('een antwoord leunt niet op wat alleen in een opdracht van een andere les stond', () => {
    // "In die les veranderde je zelf de cookie in het tabblad App": dat was
    // opdracht 3 van Onthouden met een cookie, niet de les zelf.
    expect(tekstVan('server-weet')).not.toContain('In die les veranderde je zelf de cookie');
  });
});

// Patronen uit dezelfde doorloop, voor Wie mag wat en Cookies afschermen samen.
describe('Wie mag wat en Cookies afschermen: elk scherm en elke fout op zichzelf', () => {
  const REEKSEN = ['toegang', 'cookies'];
  const lessenVan = (map: string) =>
    (
      (sidebars.veiligheidSidebar as unknown as (string | { items: string[] })[]).find(
        (c): c is { items: string[] } =>
          typeof c !== 'string' && c.items[0]?.startsWith(`veiligheid/${map}/`),
      )?.items ?? []
    ).map((id) => id.slice(`veiligheid/${map}/`.length));
  const bron = (map: string, stap: string) =>
    readFileSync(join(VEILIGHEID, map, `${stap}.mdx`), 'utf8');
  // Wat vóór de opdrachten staat: de uitleg, het groene blok en Er gaat iets mis.
  // Een praktijkpagina heeft `## Opdracht: …` met een naam erachter.
  const OPDRACHTEN = /\n## Opdracht(?:en)?(?:: [^\n]*)?\n/;
  const hoofdtekst = (tekst: string) => tekst.split(OPDRACHTEN)[0];
  const opdrachten = (tekst: string) => tekst.split(OPDRACHTEN)[1] ?? '';

  it('de hoofdtekst noemt geen script dat alleen in een opdracht gemaakt wordt', () => {
    // "zoals dief.py in les 2": dief.py bestaat alleen in opdracht 1 van les 2.
    for (const map of REEKSEN) {
      const lessen = lessenVan(map);
      const alleenInOpdracht = new Set(
        lessen.flatMap((stap) =>
          [
            ...opdrachten(bron(map, stap)).matchAll(
              /\{\/\* bestand: ([\w./-]+) \*\/\}|Maak [^.]*?`([\w-]+\.py)`/g,
            ),
          ].map((m) => m[1] ?? m[2]),
        ),
      );
      for (const stap of lessen)
        for (const naam of [
          ...hoofdtekst(bron(map, stap)).matchAll(/\{\/\* bestand: ([\w./-]+) \*\/\}/g),
        ])
          alleenInOpdracht.delete(naam[1]);
      const fout = lessen.flatMap((stap) =>
        [...alleenInOpdracht]
          .filter((naam) => hoofdtekst(bron(map, stap)).includes(naam))
          .map((naam) => `${map}/${stap}: ${naam}`),
      );
      expect(fout).toEqual([]);
    }
  });

  it('de hoofdtekst wijst niet naar een opdracht van de reeks zelf', () => {
    // Er gaat iets mis in elk-endpoint noemde "het script in opdracht 1", een
    // fout die alleen met dat script ontstond, op een tabblad vóór de
    // opdrachten. "opdracht 5 van Sessies" (een andere les) mag, "opdracht 2
    // van les 3" (dezelfde reeks) niet.
    const fout = REEKSEN.flatMap((map) =>
      lessenVan(map).flatMap((stap) =>
        [
          ...hoofdtekst(bron(map, stap))
            .replace(/\s+/g, ' ')
            .matchAll(/\bopdracht \d+\b(?! van (?!les \d))/gi),
        ].map((m) => `${map}/${stap}: ${m[0]}`),
      ),
    );
    expect(fout).toEqual([]);
  });

  it('geen scherm begint midden in een genummerde lijst', () => {
    // In cookies/zwakheid stond "1." in de stap In de ontwikkelaarstools, en
    // begon de stap In de Console met "2. Typ in de Console".
    const fout: string[] = [];
    for (const map of REEKSEN)
      for (const stap of lessenVan(map)) {
        const zonderCode = bron(map, stap).replace(/```[\s\S]*?```/g, '');
        for (const scherm of zonderCode.split(/^#{2,3} /m).slice(1)) {
          const eerste = scherm
            .split('\n')
            .slice(1)
            .find((regel) => regel.trim() && !/^\{\/\*.*\*\/\}$/.test(regel.trim()));
          if (eerste && /^\d+\. /.test(eerste) && !/^1\. /.test(eerste))
            fout.push(`${map}/${stap}: ${scherm.split('\n')[0]}`);
        }
      }
    expect(fout).toEqual([]);
  });

  it('de opdracht van de praktijk zegt welk uitklapblok hij nodig heeft', () => {
    // De pagina zegt bij Wat grote sites nog meer doen "Klap open wat je wilt
    // lezen", maar de moderator (een rol) en secure stonden alleen in een
    // uitklapblok. Wie ze dicht liet, kon die situatie niet beantwoorden.
    const fout: string[] = [];
    for (const map of REEKSEN) {
      const tekst = bron(map, 'praktijk').replace(/^---[\s\S]*?---/, '');
      const start = tekst.search(/^#{2,4} Wat grote sites nog meer doen/m);
      const opdracht = tekst.slice(tekst.search(/^## Opdracht/m));
      const sectie = tekst.slice(start, tekst.search(/^## Opdracht/m));
      const intro = opdracht.split('<details>')[0];
      const antwoord =
        opdracht.match(/<summary>Antwoord<\/summary>([\s\S]*?)<\/details>/)?.[1] ?? '';
      const zichtbaar = tekst
        .slice(0, tekst.search(/^## Opdracht/m))
        .replace(/<details>[\s\S]*?<\/details>/g, '')
        .toLowerCase();
      const blokken = [
        ...sectie.matchAll(/<details>\s*<summary>([^<]*)<\/summary>([\s\S]*?)<\/details>/g),
      ].map((m) => ({
        sleutel: m[1].split(':')[0].trim(),
        termen: [...`${m[1]} ${m[2]}`.matchAll(/\*\*([^*]+)\*\*|`([^`]+)`/g)]
          .map((t) => (t[1] ?? t[2]).toLowerCase())
          .filter((t) => t.length >= 3),
      }));
      expect(blokken.length, map).toBeGreaterThan(1);
      const woord = (term: string) =>
        new RegExp(`(^|[^\\wé])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\wé])`);
      for (const punt of antwoord.split(/^\d+\. /m).slice(1)) {
        // Een punt dat naar een les van de reeks linkt, staat daar.
        if (punt.includes('(site:fullstack/docs/veiligheid/')) continue;
        for (const blok of blokken)
          for (const term of blok.termen)
            if (
              woord(term).test(punt.toLowerCase()) &&
              !woord(term).test(zichtbaar) &&
              !intro.includes(blok.sleutel)
            )
              fout.push(`${map}: "${term}" staat alleen in ${blok.sleutel}`);
      }
    }
    expect(fout).toEqual([]);
  });
});

// De review van PR #284 (december 2026).
describe('Wie mag wat, na de review van december 2026', () => {
  const tekstVan = (stap: string) =>
    readFileSync(join(VEILIGHEID, 'toegang', `${stap}.mdx`), 'utf8');
  const sectie = (tekst: string, kop: string) =>
    tekst.split(new RegExp(`^## ${kop.replace('?', '\\?')}$`, 'm'))[1]?.split(/^## /m)[0] ?? '';

  it('het scherm met de hele functie heeft alleen de functie en de regel van Alex', () => {
    // Met de link naar Server of browser? eronder stonden 11 van de 12 regels
    // in beeld, en de return half onder de rand van zijn vak (gemeten op
    // 1280×720). De link staat nu bij de tabel met wie een waarde bepaalt.
    const tekst = tekstVan('server-weet');
    const terug = sectie(tekst, 'Zet de goede controle terug').split('<Voorspel')[0];
    expect(terug).not.toContain('server-of-browser');
    // Tussen de laatste code en de vraag staat een alinea: direct onder code
    // zet de build een vraag ernaast, en dan is de controlevraag geen eigen
    // stap meer (toen de link wegging, was het scherm 282 pixels te lang).
    expect(terug.trimEnd().endsWith('```')).toBe(false);
    expect(sectie(tekst, 'Wie bepaalt deze waarde?')).toContain(
      '](site:fullstack/docs/FastAPI/in-de-browser/server-of-browser)',
    );
  });

  it('in je eigen project: dat de eigenaar nog mag, test de leerling in de opdracht', () => {
    const tekst = tekstVan('eigen-project');
    const opdracht = tekst.split(/^### Opdracht 1: Make - In je eigen project$/m)[1] ?? '';
    expect(opdracht.split('<details>')[0]).toMatch(/als Sara haar eigen bericht/);
  });
});
