import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// In de reeks Te veel verzoeken stond nergens dat @limiter.limit ónder
// @app.get moet. De uitleg van de regel, de tekst onder het voorbeeld en het
// diagram zeiden zelfs "erboven". Andersom start de server gewoon, maar telt
// slowapi stil niets: twintig van de twintig verzoeken lukken (nagedraaid met
// slowapi 0.1.10). Deze test eist die fout met FOUT/GOED in Er gaat iets mis
// van limiet, en weert "erboven" bij de limiter in de lessen en in het diagram.
//
// te-veel gaf bij de None-fout ook een ontbrekende response: Response als
// oorzaak, maar dan komt er bij verzoek 6 wel een header mee (429, nog 0 over,
// wacht 60 seconden). En de praktijk zette onder Wat jij zelf doet cachen en
// het afbreken van lange verzoeken, niet de limiet die de leerling bouwde.

const DOCS = fileURLToPath(new URL('../../docs', import.meta.url));
const MAP = join(DOCS, 'veiligheid/dos');
const DIAGRAM = fileURLToPath(new URL('../components/VerzoekCyclus/index.tsx', import.meta.url));
const lees = (stap: string) => readFileSync(join(MAP, `${stap}.mdx`), 'utf8');
const blokken = (tekst: string, taal = 'python') =>
  [...tekst.matchAll(new RegExp(`\`\`\`${taal}[^\\n]*\\n([\\s\\S]*?)\`\`\``, 'g'))].map(
    (m) => m[1],
  );
const sectie = (tekst: string, kop: string) =>
  tekst.split(new RegExp(`^## ${kop}\\s*$`, 'm'))[1]?.split(/^## /m)[0] ?? '';
const zinnen = (tekst: string) => tekst.split(/(?<=[.?!])\s+|\n\s*\n/);

describe('Te veel verzoeken (DoS)', () => {
  it('limiet: Er gaat iets mis heeft de verkeerde volgorde met FOUT en GOED', () => {
    const fouten = sectie(lees('limiet'), 'Er gaat iets mis');
    const volgorde = blokken(fouten).find((blok) => {
      const [fout, goed = ''] = blok.split('# GOED');
      const limietFout = fout.indexOf('@limiter.limit');
      const limietGoed = goed.indexOf('@limiter.limit');
      return (
        fout.includes('# FOUT') &&
        limietFout !== -1 &&
        limietFout < fout.indexOf('@app.') &&
        goed.indexOf('@app.') !== -1 &&
        goed.indexOf('@app.') < limietGoed
      );
    });
    expect(volgorde, 'FOUT: @limiter.limit boven @app., GOED: eronder').toBeDefined();
    expect(fouten).toContain('Gelukt: 20 van de 20');
  });

  it('de uitleg van de regel met @limiter.limit zegt: direct onder @app.get', () => {
    const uitleg = lees('limiet').split('<CodeUitleg>')[1]?.split('</CodeUitleg>')[0] ?? '';
    const regels = (blokken(uitleg)[0] ?? '').split('\n');
    const n = regels.findIndex((r) => r.startsWith('@limiter.limit')) + 1;
    expect(n).toBeGreaterThan(0);
    const regel = uitleg.match(new RegExp(`<Regel n=\\{${n}\\}>([\\s\\S]*?)</Regel>`))?.[1] ?? '';
    expect(regel).toContain('onder `@app.get`');
  });

  it('nergens staat de limiet "erboven", ook niet in het diagram', () => {
    const fout: string[] = [];
    for (const naam of readdirSync(MAP).filter((n) => n.endsWith('.mdx'))) {
      for (const zin of zinnen(readFileSync(join(MAP, naam), 'utf8'))) {
        if (/erboven/i.test(zin) && /limi(ter|et)/i.test(zin)) fout.push(`${naam}: ${zin}`);
      }
    }
    const dos = readFileSync(DIAGRAM, 'utf8').match(/const DOS_STAPPEN[\s\S]*?\n\];/)?.[0] ?? '';
    expect(dos).toContain('@limiter.limit');
    for (const zin of zinnen(dos)) {
      if (/erboven/i.test(zin)) fout.push(`DOS_STAPPEN: ${zin.trim()}`);
    }
    expect(fout).toEqual([]);
  });

  it('te-veel: None komt van een server zonder headers_enabled, niet van response', () => {
    const delen = sectie(lees('te-veel'), 'Er gaat iets mis').split(/^### /m).slice(1);
    const none = delen.find((d) => d.includes('nog None over')) ?? '';
    const oorzaak = none.split('**Oorzaak:**')[1]?.split('**Oplossing:**')[0] ?? '';
    expect(oorzaak).toContain('headers_enabled');
    expect(oorzaak).not.toContain('response');
    // Zonder response: Response zijn de eerste vijf een 500, en heeft de 429
    // van slowapi de headers wel.
    const zonderResponse = delen.find((d) => d.includes('must be an instance')) ?? '';
    expect(zonderResponse).toContain('Verzoek 5: 500, nog None over');
    expect(zonderResponse).toContain('Verzoek 6: 429, nog 0 over, wacht 60 seconden');
  });

  it('de praktijk begint bij de limiet, en houdt cachen in een uitklapblok', () => {
    const tekst = lees('praktijk');
    const zelf = sectie(tekst, 'Wat jij zelf doet');
    expect(zelf).toContain('@limiter.limit');
    expect(zelf).toContain('](site:fullstack/docs/veiligheid/dos/limiet)');
    expect(zelf).not.toMatch(/cachen/i);
    expect(zelf).not.toMatch(/te lang duurt/);
    const groot = sectie(tekst, 'Wat grote sites nog meer doen');
    expect(groot).toMatch(/<details>\s*<summary>[^<]*<\/summary>[\s\S]*Cachen[\s\S]*?<\/details>/);
    // Wie om en om bij drie servers aanklopt, mag drie keer zo vaak; de
    // situatie zei eerst dat de limiet "maar voor een derde" werkte.
    expect(tekst).toMatch(/drie servers, en iemand mag\s+ineens\s+drie keer zo vaak/);
  });

  it('In je eigen project geeft de uitvoer voor de omleiding én voor het htmx-formulier', () => {
    // Het antwoord beloofde tien keer 303. Met het htmx-formulier geeft
    // POST /gastenboek een HTMLResponse, en dan staat er tien keer 200
    // (nagespeeld met slowapi 0.1.10).
    const delen = lees('te-veel').split(/^### /m);
    const eigen = delen.find((d) => /^Opdracht \d+: Make - In je eigen project/.test(d)) ?? '';
    expect(eigen).toContain('status 303');
    expect(eigen).toContain('HTMLResponse');
    expect(eigen).toContain('`status 200`');
  });

  it('een geciteerde bind-fout heeft de vorm van fastapi dev, niet van uvicorn zonder reload', () => {
    // "error while attempting to bind on address" logt uvicorn alleen zonder
    // reload. fastapi dev bindt zelf en logt de kale fout: op Linux
    // "[Errno 98] Address already in use", op Windows "[WinError 10048] …".
    const fout: string[] = [];
    for (const map of [MAP, join(DOCS, 'veiligheid/xss')]) {
      for (const naam of readdirSync(map).filter((n) => n.endsWith('.mdx'))) {
        const tekst = readFileSync(join(map, naam), 'utf8');
        if (tekst.includes('error while attempting to bind')) fout.push(`${naam}: asyncio-vorm`);
        if (tekst.includes('### Address already in use') && !tekst.includes('[WinError 10048]'))
          fout.push(`${naam}: geen WinError 10048`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('een les die een tijd meet, laat eerst de herstart van fastapi dev afwachten', () => {
    // Wie meet.py opslaat en meteen draait, meet de herstart mee: 565 tot 935
    // ms in plaats van een paar (nagedraaid). Het antwoord van een opdracht
    // weet het aan "dingen inladen".
    const tekst = lees('verzoek');
    const voorGelukt = tekst.slice(0, tekst.indexOf('<Gelukt>'));
    expect(voorGelukt).toContain('Application startup complete');
    expect(tekst).not.toMatch(/dingen moet inladen/);
  });
});

// De doorloop als leerling van december 2026 vond in DoS en XSS nog: een
// antwoord voor het eigen project dat alleen werkte met sessies (zonder
// sessies vraagt POST /gastenboek naam en wachtwoord, en dan gaf het script
// twaalf keer 422 en nooit 429), controlevragen die de alinea erboven
// terugvroegen, een stap in Er gaat iets mis die "Gelukt" heette, een lege
// tussenkop, De wet onder Wat grote sites nog meer doen, en een pentest die
// een belastingtest zou zijn.
const REEKSEN = { dos: MAP, xss: join(DOCS, 'veiligheid/xss') };
const lessen = Object.entries(REEKSEN).flatMap(([reeks, map]) =>
  readdirSync(map)
    .filter((n) => n.endsWith('.mdx'))
    .map((naam) => ({ id: `${reeks}/${naam}`, tekst: readFileSync(join(map, naam), 'utf8') })),
);

describe('Te veel verzoeken en HTML van een bezoeker: wat een leerling ziet', () => {
  it('In je eigen project werkt het script ook zonder sessies', () => {
    const delen = lees('te-veel').split(/^### /m);
    const eigen = delen.find((d) => /^Opdracht \d+: Make - In je eigen project/.test(d)) ?? '';
    expect(eigen).toMatch(/[Zz]onder sessies/);
    const script = blokken(eigen).find((b) => b.includes('range(12)')) ?? '';
    const lus = script.slice(script.indexOf('for nummer'));
    expect(lus).toContain('"naam"');
    expect(lus).toContain('"wachtwoord"');
    expect(eigen).toContain('`422`');
  });

  it('elke controlevraag zet eerst een nieuw geval neer, en vraagt dan', () => {
    // "Waarom kost een verzoek dat slowapi weigert bijna geen werk?" stond één
    // scherm eerder letterlijk in de tekst. Een vraag met een eigen geval ervoor
    // laat de leerling het idee toepassen.
    const fout: string[] = [];
    for (const { id, tekst } of lessen) {
      const vraag = tekst.match(/<Voorspel soort="Controlevraag" vraag="([^"]+)"/)?.[1];
      if (!vraag) continue;
      const zinnen = vraag.split(/(?<=[.?!])\s+(?=[A-Z])/);
      if (zinnen.length < 2 || !zinnen.at(-1)?.endsWith('?')) fout.push(`${id}: ${vraag}`);
    }
    expect(fout).toEqual([]);
  });

  it('de controlevraag van limiet vraagt niet terug wat er net stond', () => {
    const tekst = lees('limiet');
    const vraag = tekst.match(/<Voorspel soort="Controlevraag" vraag="([^"]+)"/)?.[1] ?? '';
    expect(vraag).not.toMatch(/bijna geen werk/);
  });

  it('een stap in Er gaat iets mis heet naar de fout, niet "Gelukt", en begint met een zin', () => {
    // ### Gelukt: 0 van de 20 werd in de rij stappen de knop "Gelukt". En een
    // stap die met een kaal codeblok begint, zegt niet wat er gebeurde.
    const fout: string[] = [];
    for (const { id, tekst } of lessen) {
      const mis = tekst.split(/^## Er gaat iets mis\s*$/m)[1]?.split(/^## /m)[0] ?? '';
      for (const deel of mis.split(/^### /m).slice(1)) {
        const [kop, ...rest] = deel.split('\n');
        if (/^Gelukt\b/.test(kop)) fout.push(`${id}: ${kop}`);
        if (rest.join('\n').trimStart().startsWith('```'))
          fout.push(`${id}: ${kop} begint met code`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('een tussenkop #### heeft tekst onder zich', () => {
    // #### Starten met alleen een danger-blok sloot een scherm af, en het
    // starten zelf stond op het volgende; #### Wat jij zelf doet stond leeg
    // boven een tweede ####.
    const fout: string[] = [];
    for (const { id, tekst } of lessen) {
      for (const m of tekst.matchAll(/^#### (.*)\n+(.*)/gm)) {
        if (/^(#|:::)/.test(m[2])) fout.push(`${id}: #### ${m[1]}`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('de praktijk: Wat jij zelf doet is een tabblad, en De wet hoort daarbij', () => {
    for (const [reeks, map] of Object.entries(REEKSEN)) {
      const tekst = readFileSync(join(map, 'praktijk.mdx'), 'utf8');
      expect(tekst, reeks).toMatch(/^## Wat jij zelf doet$/m);
      expect(tekst, reeks).toMatch(/^## Wat grote sites nog meer doen$/m);
      const groot = sectie(tekst, 'Wat grote sites nog meer doen');
      expect(groot, reeks).not.toMatch(/^#+ (De wet|Op een site van een ander)/m);
    }
    expect(sectie(lees('praktijk'), 'Wat jij zelf doet')).toMatch(/^#+ De wet$/m);
    // Een pentest zoekt zwakheden; een belastingtest meet hoeveel een site aankan.
    expect(lees('praktijk')).not.toMatch(/pentest/i);
  });

  it('een opdracht in de reeks is geen herhaling van een opdracht uit gereedschap', () => {
    const titels = (tekst: string) =>
      [...tekst.matchAll(/^### Opdracht \d+: \w+ - (.+)$/gm)].map((m) => m[1].toLowerCase());
    const gereedschap = new Set(
      titels(readFileSync(join(DOCS, 'veiligheid/gereedschap.mdx'), 'utf8')),
    );
    const fout = lessen.flatMap(({ id, tekst }) =>
      titels(tekst)
        .filter((titel) => gereedschap.has(titel))
        .map((titel) => `${id}: ${titel}`),
    );
    expect(fout).toEqual([]);
  });

  it('limiet: een script herken je aan tientallen verzoeken, en elk endpoint telt apart', () => {
    // Het gastenboek uit XSS vraagt met every 5s twaalf keer per minuut de
    // lijst op. "Meer dan een paar per minuut is een script" klopte dan niet.
    const tekst = lees('limiet');
    expect(tekst).not.toMatch(/een paar verzoeken per\s+minuut/);
    expect(tekst.split(/^## Er gaat iets mis\s*$/m)[0]).toMatch(/endpoint telt\s+apart/);
  });

  it('een getal dat een script print, staat in de tekst zoals het script het print', () => {
    // meet.py print 2.3, niet 2,3. Per zin en niet per regel: in verzoek.mdx
    // stond "2,3 en 1,8 en 2,1" op de ene regel en "milliseconden" op de
    // volgende, en dan zag de test het niet.
    const fout = lessen.flatMap(({ id, tekst }) =>
      zinnen(tekst.replace(/```[\s\S]*?```/g, '').replace(/\s+/g, ' '))
        .filter((z) => /\d,\d/.test(z) && /milliseconden/.test(z))
        .map((z) => `${id}: ${z}`),
    );
    expect(fout).toEqual([]);
  });
});

describe('Te veel verzoeken, na de review van december 2026', () => {
  it('De wet staat in de praktijk onder de limiet, als tussenkop', () => {
    // Als eigen stap paste De wet samen met Een limiet per bezoeker op één
    // scherm (56 pixels vrij), zoals in de praktijk van de andere reeksen.
    expect(lees('praktijk')).toMatch(/^#### De wet$/m);
  });
});
