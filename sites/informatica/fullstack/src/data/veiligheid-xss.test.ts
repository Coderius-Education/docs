import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import sidebars from '../../sidebars';

// De reeks XSS ging alleen over opgeslagen HTML: het gastenboek. Twee vormen
// uit DVWA ontbraken. Reflected XSS: de HTML zit in een link, en de server zet
// hem terug in de pagina zonder iets op te slaan (de les url, /zoek?term=). En
// DOM-XSS: JavaScript zet tekst met innerHTML in de pagina, en dan helpt
// escape() op de server niet, want de server ziet de tekst nooit (de les
// browser). Deze
// test pint de plek van die twee lessen vast, dat /zoek in elke latere stand
// blijft en escapet, en weert innerHTML met een waarde in de hele cursus,
// tenzij het blok {/* onveilig-voorbeeld: reden */} heeft.

const DOCS = fileURLToPath(new URL('../../docs', import.meta.url));
const MAP = join(DOCS, 'veiligheid/xss');
const lees = (stap: string) => readFileSync(join(MAP, `${stap}.mdx`), 'utf8');
const blokken = (tekst: string, taal = 'python') =>
  [...tekst.matchAll(new RegExp(`\`\`\`${taal}[^\\n]*\\n([\\s\\S]*?)\`\`\``, 'g'))].map(
    (m) => m[1],
  );
const stand = (tekst: string) =>
  blokken(tekst.slice(tekst.indexOf('<summary>Zo ziet je `main.py` er nu uit')))[0] ?? '';

type Categorie = { label: string; items: string[] };
const reeks = (sidebars.veiligheidSidebar as unknown as (string | Categorie)[]).find(
  (c): c is Categorie => typeof c !== 'string' && c.items[0]?.startsWith('veiligheid/xss/'),
);
const stappen = (reeks?.items ?? []).map((i) => i.slice('veiligheid/xss/'.length));

function bestanden(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) return bestanden(pad);
    return /\.mdx?$/.test(naam) ? [pad] : [];
  });
}

describe('HTML van een bezoeker (XSS)', () => {
  it('heeft reflected XSS na escapen, en DOM-XSS na |safe', () => {
    expect(stappen).toEqual([
      'gastenboek',
      'zwakheid',
      'escape',
      'url',
      'templates',
      'safe',
      'browser',
      'textcontent',
      'eigen-project',
      'praktijk',
    ]);
  });

  it('de zoekpagina zet de term eerst zonder escape terug, en de stand escapet hem', () => {
    const tekst = lees('url');
    expect(blokken(tekst)[0]).toContain('{term}</p>');
    expect(tekst).toMatch(/\{\/\* onveilig-voorbeeld: [^*]+\*\/\}\s*<CodeUitleg>\s*```python/);
    expect(stand(tekst)).toContain('{escape(term)}');
  });

  it('elke stand na de zoekpagina houdt /zoek, met escape om de term', () => {
    for (const stap of stappen.slice(stappen.indexOf('url'))) {
      const code = stand(lees(stap));
      if (!code) continue;
      expect(code, stap).toContain('@app.get("/zoek")');
      expect(code, stap).toContain('{escape(term)}');
    }
  });

  it('de les over innerHTML zegt waarom escape op de server niet helpt, en eindigt met textContent', () => {
    const tekst = lees('browser');
    expect(tekst).toContain('## Waarom `escape` hier niet helpt');
    expect(blokken(tekst, 'js')[0]).toContain('voorbeeld.innerHTML = veld.value;');
    const js = blokken(lees('textcontent'), 'js');
    expect(js[0]).toContain('voorbeeld.textContent = veld.value;');
    expect(js.at(-1)).toContain('voorbeeld.textContent = veld.value;');
    expect(js.at(-1)).not.toContain('innerHTML');
  });

  it('de eerste les zegt dat het gastenboek van de reeks geen accounts heeft', () => {
    // De basis eindigt met accounts en een wachtwoordveld; dit gastenboek heeft
    // ze niet, en dat stond er niet bij.
    const tekst = lees('gastenboek');
    expect(tekst).toContain('zonder accounts');
    expect(tekst).toContain('wachtwoordveld');
  });

  it('de eerste les met hx-trigger="load, …" legt load en de komma uit', () => {
    // De htmx-lessen kennen alleen every; load en twee triggers met een komma
    // kwamen in de reeks zonder uitleg.
    const eerste = stappen.find((stap) => lees(stap).includes('hx-trigger="load, '));
    expect(eerste).toBe('gastenboek');
    const proza = lees('gastenboek').replace(/```[\s\S]*?```/g, '');
    expect(proza).toMatch(/`load`[^.]*geladen/);
    expect(proza).toMatch(/komma/);
  });

  it('de les over innerHTML zegt dat de link een tweede keer een 304 geeft', () => {
    // De les beloofde een regel met 200; open je de link opnieuw, dan staat er
    // 304 Not Modified (nagedraaid in Chromium).
    expect(lees('browser')).toContain('304 Not Modified');
  });

  it('een lijst-uitvoer in de hoofdtekst komt na "gastenboek.db weg" in dezelfde les', () => {
    // De opdrachten van les 3 en les 5 laten Noor een bericht schrijven. De les
    // erna beloofde een lijst met alleen Sara, en de leerling zag er een
    // <li> van Noor bij (nagedraaid). Wie een <li>-uitvoer belooft, laat eerst
    // de database weggooien.
    const fout: string[] = [];
    for (const stap of stappen) {
      const tekst = lees(stap);
      const mis = tekst.indexOf('\n## Er gaat iets mis\n');
      const hoofd = mis === -1 ? tekst : tekst.slice(0, mis);
      for (const m of hoofd.matchAll(/```(\w*)[^\n]*\n([\s\S]*?)```/g)) {
        if (!['', 'text'].includes(m[1]) || !m[2].includes('<li>')) continue;
        if (!hoofd.slice(0, m.index).includes('`gastenboek.db` weg')) {
          fout.push(`${stap}: ${m[2].split('\n').find((r) => r.includes('<li>'))}`);
        }
      }
    }
    expect(fout).toEqual([]);
  });

  it('de les die de lijst naar een template zet, noemt TemplateNotFound', () => {
    // Staat het template niet in templates/, dan geeft de lijst een 500, en
    // htmx laat een open pagina stil de oude lijst houden (nagedraaid).
    const eerste = stappen.find((stap) => lees(stap).includes('Jinja2Templates('));
    expect(eerste).toBe('templates');
    const mis = lees('templates').split(/^## Er gaat iets mis\s*$/m)[1] ?? '';
    expect(mis).toContain('### TemplateNotFound');
    expect(mis).toContain("not found in search path: 'templates'");
  });

  it('In je eigen project noemt de omleiding en het htmx-antwoord', () => {
    // Het eigen gastenboek antwoordt met een RedirectResponse, of na htmx met
    // een HTMLResponse; beide komen in de route voor.
    const tekst = lees('eigen-project');
    expect(tekst).toContain('RedirectResponse');
    expect(tekst).toContain('HTMLResponse');
  });

  for (const pad of bestanden(DOCS)) {
    const tekst = readFileSync(pad, 'utf8');
    if (!tekst.includes('innerHTML =')) continue;
    it(`${relative(DOCS, pad)}: innerHTML met een waarde alleen in een gemarkeerd onveilig voorbeeld`, () => {
      const fout: string[] = [];
      for (const m of tekst.matchAll(/```(?:js|javascript|html)[^\n]*\n([\s\S]*?)```/g)) {
        if (!/\.innerHTML\s*=/.test(m[1])) continue;
        const ervoor = tekst.slice(Math.max(0, (m.index ?? 0) - 300), m.index);
        const gemarkeerd = /\{\/\* onveilig-voorbeeld: \S[^*]*\*\/\}\s*(<CodeUitleg>\s*)?$/.test(
          ervoor,
        );
        if (!gemarkeerd) fout.push(m[1].split('\n').find((r) => r.includes('innerHTML')) ?? '');
      }
      expect(fout).toEqual([]);
    });
  }
});

// De doorloop als leerling van december 2026 vond in deze reeks nog:
// een textContent-fix die door de cache van de browser niets leek te doen,
// een eigen-projectles die zocht op een vorm die de cursus niet meer schrijft
// (HTMLResponse(f) terwijl het antwoord tekst = f"…" is) en een Gelukt-blok
// dat ook zonder wijziging slaagde, controlevragen die de alinea erboven
// terugvroegen, uitleg van een script op een ander scherm dan het script, en
// een antwoord dat bij een leeg gastenboek een 500 gaf.
const sectie = (tekst: string, kop: string) =>
  tekst.split(new RegExp(`^## ${kop}\\s*$`, 'm'))[1]?.split(/^## /m)[0] ?? '';
const hoofdtekst = (tekst: string) => tekst.split(/^## Er gaat iets mis\s*$/m)[0];
const zonderCode = (tekst: string) => tekst.replace(/```[\s\S]*?```/g, '');

describe('HTML van een bezoeker: wat een leerling ziet', () => {
  it('een les die een bestaand script in static/ verandert, zegt hoe je de cache omzeilt', () => {
    // StaticFiles stuurt geen Cache-Control mee; Chrome gebruikt dan zijn
    // eigen cache, en een oude voorbeeld.js bleef na opslaan en F5 vet geven
    // (nagespeeld in Chromium). Wie dat treft, denkt dat textContent niet helpt.
    const fout: string[] = [];
    const gemaakt = new Set<string>();
    for (const stap of stappen) {
      const tekst = lees(stap);
      const veranderd = [...zonderCode(hoofdtekst(tekst)).matchAll(/static\/js\/([\w-]+\.js)/g)]
        .map((m) => m[1])
        .filter((naam) => gemaakt.has(naam));
      if (veranderd.length && blokken(hoofdtekst(tekst), 'js').length) {
        if (!hoofdtekst(tekst).includes('Ctrl+Shift+R')) fout.push(`${stap}: Ctrl+Shift+R`);
        if (!sectie(tekst, 'Er gaat iets mis').includes('#als-je-wijziging-niet-doorkomt'))
          fout.push(`${stap}: Er gaat iets mis linkt niet naar De cache`);
      }
      for (const m of tekst.matchAll(/bestand: static\/js\/([\w-]+\.js)/g)) gemaakt.add(m[1]);
    }
    expect(stappen).toContain('textcontent');
    expect(fout).toEqual([]);
  });

  it('In je eigen project zoekt naar de vorm die de cursus schrijft, en test de naam', () => {
    // De cursus schrijft het antwoord als tekst = f"Bedankt, {naam}. …" met
    // return HTMLResponse(tekst). Zoeken op HTMLResponse(f vond die plek niet,
    // en een <b>vet</b> als bericht komt alleen in templates, die al escapen:
    // het groene blok slaagde ook zonder één wijziging.
    const tekst = lees('eigen-project');
    const hoofd = hoofdtekst(tekst);
    expect(hoofd).not.toContain('naar `HTMLResponse(f`');
    expect(hoofd).toContain('tekst = f"Bedankt, {naam}');
    const gelukt = hoofd.match(/<Gelukt>([\s\S]*?)<\/Gelukt>/)?.[1] ?? '';
    expect(gelukt).toContain('`<b>Sara</b>`');
    expect(gelukt).toContain('Bedankt, <b>Sara</b>.');
    // De opdracht vraagt iets anders dan de les net deed.
    const opdracht = tekst.split(/^### Opdracht \d+: Make - In je eigen project/m)[1] ?? '';
    expect(opdracht.split('<details>')[0]).toMatch(/\|safe/);
    expect(opdracht.split('<details>')[0]).not.toContain('HTMLResponse');
  });

  it('de uitleg van een stuk code staat op hetzelfde scherm als die code', () => {
    // browser: de stap na het script legde location.search en URLSearchParams
    // uit zonder de code erbij. gastenboek: load en every zonder de div.
    const stapVan = (tekst: string, woord: string) =>
      tekst.split(/^#{2,3} /m).find((deel) => zonderCode(deel).includes(woord)) ?? '';
    const browser = stapVan(lees('browser'), '`URLSearchParams`');
    expect(blokken(browser, 'js').join('')).toContain('URLSearchParams');
    const gastenboek = stapVan(lees('gastenboek'), 'komt `every 5s` erbij');
    expect(blokken(gastenboek, 'html').join('')).toContain('hx-trigger="load, every 5s"');
  });

  it('een zoekveld uit les 4 staat in het bestand van les 7, of de les zegt dat je het terugzet', () => {
    const tekst = lees('browser');
    const pagina = blokken(tekst, 'html')[0];
    if (!pagina.includes('action="/zoek"')) expect(tekst).not.toMatch(/zoekveld[^.]*laat je staan/);
  });

  it('url legt params= en antwoord.url uit', () => {
    const proza = zonderCode(hoofdtekst(lees('url')));
    expect(proza).toContain('`params=`');
    expect(proza).toContain('`antwoord.url`');
  });

  it('een antwoord dat het eerste bericht toont, werkt ook bij een leeg gastenboek', () => {
    // "eerste": alle_berichten[0]["bericht"] gaf met een lege database een
    // IndexError, en htmx laat die 500 stil weg (nagedraaid).
    const fout: string[] = [];
    for (const stap of stappen) {
      for (const antwoord of lees(stap).split('<summary>Antwoord</summary>').slice(1)) {
        const deel = antwoord.split('</details>')[0];
        const code = [...deel.matchAll(/```\w*[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]);
        const proza = zonderCode(deel);
        if (/\[0\](\[|\.)/.test(proza)) fout.push(`${stap}: [0] in de tekst`);
        for (const blok of code) {
          // De if staat vóór de [0]: een if ergens anders in het blok
          // beschermt hem niet.
          const nul = blok.search(/\[0\]/);
          if (nul >= 0 && !/\bif\b/.test(blok.slice(0, nul))) fout.push(`${stap}: ${blok.trim()}`);
        }
      }
    }
    expect(fout).toEqual([]);
  });
});

// De review van PR #284 (december 2026).
describe('HTML van een bezoeker, na de review van december 2026', () => {
  it('de controlevraag van escape beschrijft code die draait', () => {
    // "Je kopieert de regels uit berichten_lijst, maar zonder de twee met
    // escape": dan bestaan naam en tekst niet meer, en geeft de f-string een
    // NameError (een 500), geen vet bericht. Geen van de drie antwoorden klopte.
    const vraag =
      lees('escape').match(/<Voorspel soort="Controlevraag" vraag="([^"]+)"/)?.[1] ?? '';
    expect(vraag).not.toMatch(/zonder de twee/);
    expect(vraag).toContain("bericht['bericht']");
    expect(vraag).toMatch(/zonder escape in de f-string/);
  });

  it('in je eigen project: de naam testen staat op het scherm van de naam', () => {
    // De stap Testen met een naam was een zin en het Gelukt-blok, en paste
    // samen met De naam na het versturen op één scherm (114 pixels vrij).
    const tekst = lees('eigen-project');
    const naam = tekst.split(/^## De naam na het versturen$/m)[1]?.split(/^## /m)[0] ?? '';
    expect(naam).not.toMatch(/^### /m);
    expect(naam).toMatch(/^#### Testen met een naam$/m);
  });

  it('in je eigen project: het antwoord doet de naam na het versturen niet nog eens voor', () => {
    // De opdracht vraagt "de rest van je project"; het antwoord legde nog de
    // htmx-return met escape(mijn['naam']) uit, die het eerste scherm al deed,
    // met een "dat" dat nergens meer naar wees.
    const tekst = lees('eigen-project');
    const antwoord = tekst.split('<summary>Antwoord</summary>')[1] ?? '';
    expect(antwoord).not.toContain("escape(mijn['naam'])");
    expect(antwoord).not.toMatch(/dan is dat de `return`/);
    expect(antwoord).toContain('](#de-naam-na-het-versturen)');
  });
});
