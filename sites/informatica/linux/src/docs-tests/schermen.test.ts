import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Scherm, leesCursus, waar } from '@coderius/shared/testhulp/cursus';
import { describe, expect, it } from 'vitest';

// Wat bij deze cursus hoort: de oefenterminal naast de les, en koppen zonder
// nummer. De regels voor elk scherm van elke cursus staan in
// packages/shared/elk-scherm.test.ts.

const { map: SITE, lessen: paginas, schermen } = leesCursus('linux');
const lessen = paginas.filter((les) => /^(terminal|wsl)\//.test(les.naam));

describe('elk scherm van een les staat op zichzelf', () => {
  it('de oefenterminal heet de oefenterminal, niet "de terminal hieronder"', () => {
    // Op een breed scherm staat hij naast de tekst, op een telefoon eronder,
    // en bij een opdracht tussen de tekst en de tip.
    const fout = lessen
      .filter((les) => les.naam.startsWith('terminal/'))
      .flatMap((les) =>
        [
          ...les.bron.matchAll(
            /[^\n]*\b(terminal (hieronder|hierboven|hiernaast|rechts|links)|(onder|boven|naast) de (oefen)?terminal)\b[^\n]*/gi,
          ),
        ].map((m) => `${les.naam}: ${m[0].slice(0, 90)}`),
      );
    expect(fout).toEqual([]);
  });

  it('Shift+Tab uit de oefenterminal belooft geen plek die van de breedte afhangt', () => {
    // "Shift+Tab gaat terug naar de tekst" (1.3) klopte op een telefoon. Op
    // een breed scherm staat de oefenterminal naast de les, in de HTML na de
    // panelen, en dan kwam Shift+Tab eerst bij de knop Volgende.
    const fout = lessen.flatMap((les) =>
      les.bron
        .split('\n')
        .filter((regel) => /Shift\+Tab[^.]*\bnaar de (tekst|les|uitleg)\b/i.test(regel))
        .map((regel) => `${les.naam}: ${regel.slice(0, 80)}`),
    );
    expect(fout).toEqual([]);
  });

  it('een andere les heet met een site:-link, niet als kale "les 6.1"', () => {
    // "Die haal je op in les 6.1" (5.4) en "(les 7.1)" (7.5) waren gewone
    // tekst: geen link, en 7.1 was de verkeerde les (localhost staat in 5.2).
    // Schrijfgids §12: elke verwijzing naar een pagina is een site:-link, ook
    // binnen de cursus. Een nummer in de linktekst ("[6.1](site:…)") is goed.
    const fout = lessen.flatMap((les) =>
      les.bron
        .replace(/^---\n[\s\S]*?\n---\n/, '')
        .replace(/```[\s\S]*?```/g, '')
        .split('\n')
        .filter((regel) => /(?<!\[)\bles \d+\.\d+\b(?!\]\()/.test(regel))
        .map((regel) => `${les.naam}: ${regel.trim().slice(0, 80)}`),
    );
    expect(fout).toEqual([]);
  });

  it('een scherm wijst niet vooruit met "zo meteen"', () => {
    // "Die haal je zo meteen op" (6.1) wees naar de volgende stap zonder hem
    // te noemen. Wat op een ander scherm staat, heet bij zijn naam: "in de
    // volgende stap".
    const fout = schermen.flatMap((s) =>
      s.blokken
        .filter((b) => b.soort === 'tekst' && /\bzo meteen\b/i.test(b.tekst))
        .map((b) => waar(s, b.tekst)),
    );
    expect(fout).toEqual([]);
  });

  it('een stap of tabblad heeft geen nummer in zijn kop', () => {
    // De knop van een stap nummert al, en een tabblad dat "Stap 2" heet, zegt
    // niet wat erop staat: de installatie van WSL (5.1) had vier tabbladen
    // Stap 1 tot en met Stap 4. Een kop heet naar zijn inhoud; de les
    // verwijst ernaar met die naam.
    const fout = lessen.flatMap((les) =>
      [...les.bron.matchAll(/^#{2,3} Stap \d+.*$/gm)].map((m) => `${les.naam}: ${m[0]}`),
    );
    expect(fout).toEqual([]);
  });

  it('een les begint met een stap naar zijn inhoud, niet met Vooraf of De basis', () => {
    // Uitleg vóór de eerste `##` (<Voorkennis> en een alinea) werd in 7.1 en
    // 7.5 een eigen stap Vooraf: een scherm met één alinea, waar de andere
    // lessen met een kop naar hun inhoud beginnen.
    const fout = lessen
      .map((les) => schermen.find((s) => s.les === les.naam))
      .filter((s): s is Scherm => s !== undefined && /(^| › )(Vooraf|De basis)$/.test(s.naam))
      .map((s) => `${s.les} | ${s.naam}`);
    expect(fout).toEqual([]);
  });

  it('geen twee koppen met dezelfde naam op een pagina', () => {
    // Een kop is ook een adres: een link naar de tweede kwam bij de eerste uit.
    const fout = lessen.flatMap((les) => {
      const koppen = [...les.bron.matchAll(/^#{2,3} (.+)$/gm)].map((m) =>
        m[1].replace(/\s*\\\{#[^}]+\}\s*$/, '').trim(),
      );
      return koppen.filter((k, i) => koppen.indexOf(k) !== i).map((k) => `${les.naam}: ${k}`);
    });
    expect(fout).toEqual([]);
  });
});

describe('de oefenterminal staat naast de les', () => {
  const terminalLessen = lessen.filter((les) => les.naam.startsWith('terminal/'));

  it('elke les in terminal/ heeft één oefenterminal voor de hele les', () => {
    // Die staat in de kolom naast de tabbladen, bij elk scherm: de leerling
    // typt de uitleg, de voorspelvraag en de fouten erin mee. Twee zouden
    // onder elkaar in de kolom staan.
    expect(terminalLessen).toHaveLength(10);
    for (const les of terminalLessen) {
      const zonderOpdracht = [...les.bron.matchAll(/<LinuxTerminal(?![^>]*opdracht=)[^>]*\/>/g)];
      expect(zonderOpdracht, les.naam).toHaveLength(1);
    }
  });

  it('de terminal van de les staat naast elk tabblad, die van een opdracht naast het zijne', () => {
    const bron = readFileSync(join(SITE, 'src/components/LinuxTerminal/index.js'), 'utf8');
    expect(bron).toMatch(/<LesNaast heleLes=\{!props\.opdracht\}>/);
  });

  it('de terminal start pas als hij te zien is', () => {
    // In een tabblad dat dicht is, heeft hij geen maten: xterm paste zich dan
    // aan op twee kolommen, en de welkomsttekst stond op een rij van twee
    // tekens breed. Of dat in de browser klopt, meet alleen een browser.
    const bron = readFileSync(join(SITE, 'src/components/LinuxTerminal/index.js'), 'utf8');
    expect(bron).toMatch(/const teZien = \(\) =>[^;]*clientWidth > 0;/);
    expect(bron).toMatch(/if \(teZien\(\)\) start\(\);/);
    expect(bron).toMatch(/if \(!teZien\(\)\) return;\s*if \(passer\) passer\.fit\(\);/);
  });
});
