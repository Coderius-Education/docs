import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import sidebars from '../../sidebars';
import { SOORTEN, totEnMet } from '../components/Antwoorden/soorten';

// Het kernidee van de cursus: een endpoint is een soort verzoek, een pad, een
// functie en een antwoord. Leerlingen liepen daarop vast. Wat `@app.get` en
// `@app.post` zijn, stond in losse zinnen bij de eerste keer, en elke soort
// antwoord kwam in een eigen les binnen zonder dat ergens stond welke er zijn
// en wanneer je welke kiest. Nu ontleedt Je eerste endpoint het endpoint in
// vier delen, zet Een formulier versturen GET en POST naast elkaar met de
// `@app`-regel erbij, groeit de tabel met soorten antwoord per les, en staat
// alles bij elkaar op Endpoints op een rij.

const DOCS = fileURLToPath(new URL('../../docs', import.meta.url));
const OVERZICHT = 'FastAPI/eerste-server/endpoints-op-een-rij';

type Item = string | { type: string; label: string; items: Item[] };
const plat = (items: Item[]): string[] =>
  items.flatMap((i) => (typeof i === 'string' ? [i] : plat(i.items)));
const lessen = plat(sidebars.apiSidebar as unknown as Item[]);
const pad = (id: string) => `${DOCS}/${id}.mdx`;
const tekst = (id: string) => readFileSync(pad(id), 'utf8');
/** Elke pagina onder docs/, ook de naslag buiten de sidebar. */
const alleDocs = (map = DOCS): string[] =>
  readdirSync(map, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? alleDocs(`${map}/${e.name}`)
      : /\.mdx?$/.test(e.name)
        ? [`${map}/${e.name}`]
        : [],
  );
/** De sectie onder een `##`-kop, tot de volgende `##`. */
const sectie = (bron: string, kop: string) =>
  bron.split(new RegExp(`^## ${kop}.*$`, 'm'))[1]?.split(/^## /m)[0] ?? '';
/** De les zonder het hele bestand na de les en zonder de opdrachten. */
const hoofdtekst = (id: string) =>
  tekst(id)
    .replace(/<details>\s*<summary>Zo ziet je [\s\S]*?<\/details>/g, '')
    .split(/^## Opdrachten\b/m)[0];

describe('de soorten antwoord', () => {
  it('zes soorten, elk met een eigen naam en een eigen les', () => {
    expect(SOORTEN.map((s) => s.id)).toEqual([
      'json',
      'html',
      'bestand',
      'template',
      'omleiding',
      'fout',
    ]);
    expect(new Set(SOORTEN.map((s) => s.les)).size).toBe(SOORTEN.length);
  });

  it('staan in de volgorde waarin de lessen ze invoeren', () => {
    const plekken = SOORTEN.map((s) => lessen.indexOf(s.les));
    for (const [i, plek] of plekken.entries()) expect(plek, SOORTEN[i].les).toBeGreaterThan(-1);
    expect(plekken).toEqual([...plekken].sort((a, b) => a - b));
  });

  it.each(SOORTEN)('$id: de les bestaat, heet zo en gebruikt wat de tabel belooft', (soort) => {
    expect(existsSync(pad(soort.les)), soort.les).toBe(true);
    expect(tekst(soort.les).match(/^# (.+)$/m)?.[1]).toBe(soort.titel);
    expect(hoofdtekst(soort.les)).toContain(soort.kenmerk);
  });

  // Een soort die een eerdere les al in de hoofdtekst gebruikt, staat te laat
  // in de tabel: de leerling schreef hem dan al zonder dat hij erin stond.
  it.each(SOORTEN.slice(1))('$id komt in geen eerdere les voor', (soort) => {
    const eerder = lessen
      .slice(0, lessen.indexOf(soort.les))
      .filter((id) => hoofdtekst(id).includes(soort.kenmerk));
    expect(eerder).toEqual([]);
  });

  // De tabel met zes rijen staat in Een 404 sturen met een zin erboven en
  // eronder op één scherm. Met een regel code van 57 tekens en teksten van
  // 66 was elke rij drie of vier regels hoog, en het scherm op 1280×720 282
  // pixels te lang. De code breekt niet af; de teksten passen in twee regels.
  it('een regel code en de teksten in de tabel zijn kort genoeg voor zes rijen op een scherm', () => {
    for (const soort of SOORTEN) {
      expect(soort.code.length, `${soort.id}: code`).toBeLessThanOrEqual(50);
      expect(soort.krijgt.length, `${soort.id}: krijgt`).toBeLessThanOrEqual(60);
      expect(soort.kies.length, `${soort.id}: kies`).toBeLessThanOrEqual(60);
    }
  });

  // De opvulling stond eerst op een kale `.antwoorden`. In een les-tabblad zet
  // LesTabs dezelfde variabele op `.paneel table` (een klasse en een element),
  // en die won: de cellen hielden 8 pixels, en Een 404 sturen had 20 pixels
  // over in plaats van 54. Of het in de browser werkt, ziet deze test niet:
  // dat is gemeten in Chromium (5,6 pixels in een tabblad) en bewaakt de job
  // schermen. Hij pint wel vast waarom de selector dubbel staat.
  it('de tabel heeft lage rijen, op een selector die wint van die van een les-tabblad', () => {
    const opmaak = readFileSync(
      fileURLToPath(new URL('../components/Antwoorden/styles.module.css', import.meta.url)),
      'utf8',
    );
    const lesTabs = readFileSync(
      fileURLToPath(
        new URL(
          '../../../../../packages/shared/components/LesTabs/styles.module.css',
          import.meta.url,
        ),
      ),
      'utf8',
    );
    expect(lesTabs).toMatch(/^\.paneel table \{\s*--ifm-table-cell-padding:/m);
    expect(opmaak).toMatch(/^\.antwoorden\.antwoorden \{\s*--ifm-table-cell-padding: 0\.35rem/m);
    expect(opmaak).not.toMatch(/^\.antwoorden \{[^}]*--ifm-table-cell-padding/m);
    expect(opmaak).toMatch(/^\.antwoorden \{[^}]*line-height: 1\.35/m);
    expect(opmaak).toMatch(/^\.label \{[^}]*display: block/m);
  });

  // Op een telefoon hield de code 337 van de 343 pixels: een regel als
  // FileResponse("static/pages/home.html") heeft geen spatie om op te breken,
  // en de andere twee kolommen stonden buiten beeld.
  it('op een smal scherm breekt de code af, ook midden in een woord', () => {
    const opmaak = readFileSync(
      fileURLToPath(new URL('../components/Antwoorden/styles.module.css', import.meta.url)),
      'utf8',
    );
    const smal = opmaak.split('@media (max-width: 1199px)')[1] ?? '';
    expect(smal).toMatch(/\.antwoorden code \{[^}]*white-space: normal/);
    expect(smal).toMatch(/\.antwoorden code \{[^}]*overflow-wrap: anywhere/);
  });

  // Ook met code die afbreekt bleven er op 390 pixels twee kolommen van 89
  // pixels over. Daar is een rij een blok, met de kop van de kolom vóór de cel.
  it('op een telefoon staan de cellen van een rij onder elkaar, met de kop ervoor', () => {
    const opmaak = readFileSync(
      fileURLToPath(new URL('../components/Antwoorden/styles.module.css', import.meta.url)),
      'utf8',
    );
    const telefoon = opmaak.split('@media (max-width: 767px)')[1] ?? '';
    expect(telefoon).toMatch(/\.antwoorden td \{[^}]*display: block/s);
    expect(telefoon).toMatch(/td\[data-kop\]::before \{\s*content: attr\(data-kop\)/);
  });

  // Alleen het kenmerk was aan de les gekoppeld: de code in de rij kon iets
  // anders zeggen dan de les zonder dat een test het zag.
  it.each(SOORTEN)('$id: wat de rij toont, bevat de naam waaraan de les hem herkent', (soort) => {
    expect(`${soort.code} ${soort.erbij ?? ''}`).toContain(soort.kenmerk);
  });

  // Zonder detail stuurt FastAPI {"detail":"Not Found"}, hetzelfde als bij een
  // pad dat niet bestaat. De les leert juist dat je aan de tekst ziet dat je
  // eigen functie draaide.
  it('de fout heeft een eigen melding, zoals in de les', () => {
    expect(SOORTEN.find((s) => s.id === 'fout')?.code).toContain('detail=');
  });

  it('totEnMet geeft de soorten tot en met die les, en weigert een onbekende naam', () => {
    expect(totEnMet('json').map((s) => s.id)).toEqual(['json']);
    expect(totEnMet('template').map((s) => s.id)).toEqual(['json', 'html', 'bestand', 'template']);
    expect(totEnMet()).toEqual(SOORTEN);
    expect(() => totEnMet('templaat')).toThrow(/onbekende soort/);
  });
});

describe('de tabel groeit per les', () => {
  /** De les met de tabel tot en met deze soort: zijn eigen les, of een les verder. */
  const metTabel = (soort: (typeof SOORTEN)[number]) => soort.tabelIn ?? soort.les;

  // De eerste soort heeft geen tabel: een tabel van één rij is geen overzicht.
  // Je eerste endpoint ontleedt daar het endpoint zelf.
  it.each(SOORTEN.slice(1))('de tabel tot en met $id staat onder Soorten antwoord', (soort) => {
    const les = metTabel(soort);
    // Tot het hele bestand na de les: de sectie loopt in de bron door tot de
    // volgende ##, maar de build maakt van dat blok een eigen tabblad.
    const stap = sectie(tekst(les), 'Soorten antwoord').split('<details>')[0];
    expect(stap, `de sectie ## Soorten antwoord in ${les}`).not.toBe('');
    expect(stap).toContain(`<Antwoorden tot="${soort.id}" />`);
    expect(tekst(les).match(/<Antwoorden\b/g)).toHaveLength(1);
    // De stap wijst naar het hele overzicht.
    expect(stap).toContain(`(site:fullstack/docs/${OVERZICHT}#wat-kan-een-endpoint-teruggeven)`);
  });

  it('de stap staat in de uitleg: vóór de opdrachten en vóór het hele bestand', () => {
    for (const soort of SOORTEN.slice(1)) {
      const les = metTabel(soort);
      const bron = tekst(les);
      const plek = bron.indexOf('## Soorten antwoord');
      expect(plek, les).toBeGreaterThan(-1);
      expect(plek, les).toBeLessThan(bron.indexOf('## Opdrachten'));
      expect(plek, les).toBeLessThan(bron.indexOf('<summary>Zo ziet je `main.py` er nu uit'));
    }
  });

  // Templates met Jinja2 heeft al acht stappen uitleg; met een negende viel
  // de uitleg uiteen in losse tabbladen die niet op één regel pasten
  // (schermen.test.ts). De tabel staat daarom een les verder, in dezelfde
  // categorie, en de les zelf wijst ernaar.
  it('een tabel die een les verder staat, staat kort erna, en de les wijst ernaar', () => {
    const verder = SOORTEN.filter((s) => s.tabelIn);
    expect(verder.map((s) => s.id)).toEqual(['template']);
    for (const soort of verder) {
      const tabelIn = soort.tabelIn as string;
      const afstand = lessen.indexOf(tabelIn) - lessen.indexOf(soort.les);
      expect(afstand, soort.id).toBeGreaterThan(0);
      expect(afstand, soort.id).toBeLessThanOrEqual(2);
      expect(tekst(soort.les)).not.toMatch(/<Antwoorden\b/);
      expect(hoofdtekst(soort.les)).toContain(`(site:fullstack/docs/${tabelIn}#soorten-antwoord)`);
    }
  });

  it('geen andere pagina toont een tabel met een grens, ook de naslag niet', () => {
    const metGrens = alleDocs().filter((pad) => /<Antwoorden tot=/.test(readFileSync(pad, 'utf8')));
    expect(metGrens.sort()).toEqual(
      SOORTEN.slice(1)
        .map((s) => pad(metTabel(s)))
        .sort(),
    );
  });

  // "De vijfde soort antwoord" stond in de tekst, los van de tabel. Wie een
  // soort toevoegt of verplaatst, werkte de lijst bij en liet de zin staan.
  const RANG = ['eerste', 'tweede', 'derde', 'vierde', 'vijfde', 'zesde', 'zevende', 'achtste'];
  const AANTAL = ['één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht'];

  it.each(SOORTEN.slice(1))(
    '$id: het telwoord in de les klopt met de plek in de tabel',
    (soort) => {
      const plek = SOORTEN.indexOf(soort);
      const stap = sectie(tekst(metTabel(soort)), 'Soorten antwoord').split('<details>')[0];
      const genoemd = [
        ...RANG.filter((r) => new RegExp(`\\b${r} soort antwoord`).test(stap)),
        ...AANTAL.filter((a) => new RegExp(`\\b${a} soorten antwoord`).test(stap)),
      ];
      expect(genoemd, stap.slice(0, 200)).toEqual([
        ...(new RegExp(`\\b${RANG[plek]} soort antwoord`).test(stap) ? [RANG[plek]] : []),
        ...(new RegExp(`\\b${AANTAL[plek]} soorten antwoord`).test(stap) ? [AANTAL[plek]] : []),
      ]);
      expect(genoemd.length, `een telwoord in ${metTabel(soort)}`).toBeGreaterThan(0);
    },
  );

  it('de laatste les zegt hoeveel het er zijn, en de les die vooruit wijst ook', () => {
    const laatste = SOORTEN[SOORTEN.length - 1];
    expect(sectie(tekst(laatste.les), 'Soorten antwoord')).toContain(
      `alle ${AANTAL[SOORTEN.length - 1]}`,
    );
    // HTML tonen zegt hoeveel er nog komen.
    expect(sectie(tekst(SOORTEN[1].les), 'Soorten antwoord')).toContain(
      `nog ${AANTAL[SOORTEN.length - 3]} soorten`,
    );
    // Templates met Jinja2 heeft de tabel niet, maar telt wel.
    const template = SOORTEN.find((s) => s.id === 'template');
    if (!template) throw new Error('de soort template ontbreekt');
    const plek = SOORTEN.indexOf(template);
    expect(hoofdtekst(template.les)).toContain(`de ${RANG[plek]} soort antwoord`);
    expect(hoofdtekst(template.les)).toContain(`alle ${AANTAL[plek]}`);
  });
});

describe('een endpoint in vier delen', () => {
  const eerste = tekst('FastAPI/eerste-server/eerste_endpoint');
  const delen = sectie(eerste, 'Een endpoint in vier delen');

  it('Je eerste endpoint noemt de vier delen, met de code uit de les', () => {
    for (const deel of ['Soort verzoek', 'Pad', 'Functie', 'Antwoord']) {
      expect(delen, deel).toMatch(new RegExp(`^\\| ${deel} \\|`, 'm'));
    }
    expect(delen).toContain('`@app.get`');
    expect(delen).toContain('`("/info")`');
    expect(delen).toContain('`async def info():`');
    // De code in de tabel is die van het endpoint dat de leerling net schreef.
    expect(eerste.split('## Een endpoint in vier delen')[0]).toContain('async def info():');
  });

  // Eerst stond de stap vóór Meerdere endpoints, met `("/")` als pad en "het
  // stuk van het adres na 127.0.0.1:8000": daar had de leerling nog niets
  // achter getypt. Met /info is een pad te zien.
  it('de stap komt na het tweede endpoint: dan heeft de leerling een pad gezien', () => {
    expect(eerste.indexOf('## Meerdere endpoints')).toBeGreaterThan(-1);
    expect(eerste.indexOf('## Meerdere endpoints')).toBeLessThan(
      eerste.indexOf('## Een endpoint in vier delen'),
    );
    expect(eerste.indexOf('## Een endpoint in vier delen')).toBeLessThan(
      eerste.indexOf('<summary>Zo ziet je `main.py` er nu uit'),
    );
  });

  // Drie links naar latere lessen was drie keer vooruitlopen in les twee.
  it('en wijst één keer vooruit: naar het overzicht, om later op terug te komen', () => {
    const stap = delen.split('<details>')[0];
    expect(stap.match(/\]\(site:/g)).toHaveLength(1);
    expect(stap).toContain(`(site:fullstack/docs/${OVERZICHT})`);
    expect(stap).toContain('`@app.post`');
    expect(stap).toMatch(/heet een verzoek/);
  });

  // "Een endpoint is een URL" sprak de vier delen tegen: een GET en een POST
  // op hetzelfde pad zijn twee endpoints.
  it('de les opent niet meer met een endpoint als alleen een adres', () => {
    expect(eerste).not.toMatch(/Een endpoint is een URL waarop je server reageert\./);
    expect(eerste).toMatch(/^Een endpoint is een adres .* met de functie die dan draait\.$/m);
  });

  // Na een formulier herhaalt herladen de POST (nagespeeld in Chromium); de
  // les Doorsturen na opslaan bouwt daarop.
  it('herladen staat niet bij GET', () => {
    const cellen = (rij: string) => rij.split('|').map((c) => c.trim());
    // Een formulier versturen: GET is de tweede kolom van de rij over de browser.
    const formulier = tekst('FastAPI/formulieren/forms')
      .split('\n')
      .find((r) => r.startsWith('| **De browser stuurt hem als**'));
    expect(formulier).toBeDefined();
    expect(cellen(formulier as string)[2]).toMatch(/adres intypt/);
    expect(cellen(formulier as string)[2]).not.toMatch(/herla/);
    // Het overzicht: de rij die een GET stuurt.
    const get = tekst(OVERZICHT)
      .split('\n')
      .filter((r) => r.startsWith('|') && r.includes('| een GET |'));
    expect(get).toHaveLength(1);
    expect(get[0]).not.toMatch(/herla/);
    expect(tekst(OVERZICHT)).toContain('Herladen herhaalt het laatste verzoek');
  });

  it('Een formulier versturen zet GET en POST naast elkaar, met de regel die erbij hoort', () => {
    const getOfPost = sectie(tekst('FastAPI/formulieren/forms'), 'GET of POST\\?');
    expect(getOfPost).toContain('`@app.get("/naam")`');
    expect(getOfPost).toContain('`@app.post("/verstuur")`');
    expect(getOfPost).toMatch(/De browser stuurt hem als/);
    expect(getOfPost).toContain(
      '(site:fullstack/docs/FastAPI/eerste-server/eerste_endpoint#een-endpoint-in-vier-delen)',
    );
  });

  it('en de les erna zegt dat elke soort antwoord bij allebei kan', () => {
    const stap = sectie(tekst('FastAPI/formulieren/post_met_templates'), 'Soorten antwoord');
    expect(stap).toMatch(/kan bij een `@app\.get` en bij een `@app\.post`/);
  });
});

describe('Endpoints op een rij', () => {
  const overzicht = tekst(OVERZICHT);

  it('is naslag: niet in de sidebar, zonder tabbladen, gelinkt vanaf de cheatsheet', () => {
    expect(lessen).not.toContain(OVERZICHT);
    expect(overzicht.split('\n---\n')[0]).toMatch(/^les_tabs: false$/m);
    const cheatsheet = readFileSync(`${DOCS}/cheatsheet.md`, 'utf8');
    expect(cheatsheet.split('<NaslagZoeker')[0]).toContain(`(site:fullstack/docs/${OVERZICHT})`);
    expect(cheatsheet).toContain(
      '<summary>Wat kan een endpoint teruggeven? (return en raise)</summary>',
    );
  });

  it('heeft de vier delen, het soort verzoek en elke soort antwoord', () => {
    expect(overzicht).toContain('## Een endpoint in vier delen');
    expect(overzicht).toContain('## Welk soort verzoek?');
    expect(overzicht).toMatch(
      /^## Wat kan een endpoint teruggeven\? \\\{#wat-kan-een-endpoint-teruggeven\}$/m,
    );
    // Zonder grens: alle soorten, met de les erbij. Ook op de cheatsheet.
    expect(overzicht).toMatch(/^<Antwoorden \/>$/m);
    expect(readFileSync(`${DOCS}/cheatsheet.md`, 'utf8')).toMatch(/^<Antwoorden \/>$/m);
    for (const methode of ['`@app.get("/pad")`', '`@app.post("/pad")`', '`@app.delete`']) {
      expect(overzicht).toContain(methode);
    }
  });

  // Nagedraaid met TestClient (fastapi 0.165): een onbekend pad geeft 404, een
  // bestaand pad met het andere soort verzoek 405, een ontbrekend veld 422.
  it('noemt wat FastAPI zelf antwoordt als geen endpoint past', () => {
    const verzoek = sectie(overzicht, 'Welk soort verzoek\\?');
    for (const code of ['**404**', '**405**', '**422**']) expect(verzoek).toContain(code);
  });

  // Ook nagedraaid: geen return geeft `null`, een string zonder response_class
  // komt als JSON met aanhalingstekens, een 307 na een POST geeft een 405, en
  // `return HTTPException(…)` geeft een 200 met de velden van de fout als JSON.
  // En een template die met FileResponse wordt teruggestuurd, komt letterlijk
  // aan, met {{ naam }} erin.
  it('noemt de zes vergissingen die geen foutmelding geven', () => {
    const mis = sectie(overzicht, 'Als de browser iets anders krijgt');
    // Een tabel: als lijst met elk symptoom vet waren het vette zinnen op een rij.
    expect(mis.match(/^\| (?!Wat je ziet|---)/gm)).toHaveLength(6);
    expect(mis).not.toMatch(/\*\*/);
    for (const stuk of [
      '`null`',
      '`response_class=HTMLResponse`',
      '`{{ naam }}`',
      '`status_code=303`',
      '`raise HTTPException(…)`',
      '{"status_code":404,"detail":…}',
    ]) {
      expect(mis).toContain(stuk);
    }
  });

  // De vergissingen waren een tweede Er gaat iets mis, zonder link erheen en
  // met twee die daar niet stonden. Een leerling die vastloopt, zoekt daar.
  it('elke vergissing staat ook op Er gaat iets mis, en de pagina wijst ernaar', () => {
    const mis = sectie(overzicht, 'Als de browser iets anders krijgt');
    expect(mis).toContain('(site:fullstack/docs/troubleshooting)');
    const fouten = readFileSync(`${DOCS}/troubleshooting.md`, 'utf8');
    for (const stuk of [
      '<summary>In de browser staat alleen null</summary>',
      '<summary>HTML wordt als tekst getoond',
      '<summary>Je ziet accolades en aanhalingstekens in plaats van een pagina</summary>',
      'Staat `{{ naam }}` letterlijk op je pagina?',
      '<summary>405 Method Not Allowed</summary>',
      '(return in plaats van raise)</summary>',
    ]) {
      expect(fouten, stuk).toContain(stuk);
    }
    // De 405 heeft meer oorzaken dan de redirect: de rij zegt bij welke hij hoort.
    expect(mis).toMatch(/Een 405 nadat je endpoint de bezoeker doorstuurde/);
  });

  // De lessen eromheen zeggen methode (het tabblad Netwerk, 405 Method Not
  // Allowed); de naslag zei alleen soort verzoek.
  it('zegt dat het soort verzoek ook de methode heet', () => {
    expect(sectie(overzicht, 'Een endpoint in vier delen')).toMatch(/heet dit de methode/);
    expect(sectie(overzicht, 'Welk soort verzoek\\?')).toMatch(/heet het soort verzoek de methode/);
  });
});
