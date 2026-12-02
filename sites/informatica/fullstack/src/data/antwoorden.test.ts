import { existsSync, readFileSync } from 'node:fs';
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

  it('de tabel heeft eigen, lage rijen, en het woord nieuw staat onder de code', () => {
    const opmaak = readFileSync(
      fileURLToPath(new URL('../components/Antwoorden/styles.module.css', import.meta.url)),
      'utf8',
    );
    expect(opmaak).toMatch(/\.antwoorden \{[^}]*--ifm-table-cell-padding: 0\.35rem/);
    expect(opmaak).toMatch(/\.antwoorden \{[^}]*line-height: 1\.35/);
    expect(opmaak).toMatch(/\.label \{[^}]*display: block/);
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
    const stap = sectie(tekst(les), 'Soorten antwoord');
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

  it('geen andere les toont een tabel met een grens', () => {
    const tabellen = lessen.filter((id) => /<Antwoorden tot=/.test(tekst(id)));
    expect(tabellen.sort()).toEqual(SOORTEN.slice(1).map(metTabel).sort());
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
    expect(delen).toContain('`async def root():`');
    // De code in de tabel is die van het endpoint dat de leerling net schreef.
    expect(eerste.split('## Een endpoint in vier delen')[0]).toContain('async def root():');
  });

  it('en zegt waar de twee delen met meer keuzes verder gaan', () => {
    expect(delen).toContain('(site:fullstack/docs/FastAPI/formulieren/forms)');
    expect(delen).toContain('(site:fullstack/docs/FastAPI/paginas/html_tonen)');
    expect(delen).toContain(`(site:fullstack/docs/${OVERZICHT})`);
  });

  it('de stap komt na het starten van de server: eerst zien dat het werkt', () => {
    expect(eerste.indexOf('## Server starten')).toBeLessThan(
      eerste.indexOf('## Een endpoint in vier delen'),
    );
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
    expect(cheatsheet).toContain('<summary>Wat kan een endpoint teruggeven? (return)</summary>');
  });

  it('heeft de vier delen, het soort verzoek en elke soort antwoord', () => {
    expect(overzicht).toContain('## Een endpoint in vier delen');
    expect(overzicht).toContain('## Welk soort verzoek?');
    expect(overzicht).toMatch(
      /^## Wat kan een endpoint teruggeven\? \\\{#wat-kan-een-endpoint-teruggeven\}$/m,
    );
    // Zonder grens: alle soorten, met de les erbij.
    expect(overzicht).toMatch(/^<Antwoorden \/>$/m);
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
  it('noemt de vijf vergissingen die geen foutmelding geven', () => {
    const mis = sectie(overzicht, 'Als de browser iets anders krijgt');
    // Een tabel: als lijst met elk symptoom vet waren het vijf vette zinnen op een rij.
    expect(mis.match(/^\| (?!Wat je ziet|---)/gm)).toHaveLength(5);
    expect(mis).not.toMatch(/\*\*/);
    for (const stuk of [
      '`null`',
      '`response_class=HTMLResponse`',
      '`status_code=303`',
      '`raise HTTPException(…)`',
      '{"status_code":404,"detail":…}',
    ]) {
      expect(mis).toContain(stuk);
    }
  });
});
