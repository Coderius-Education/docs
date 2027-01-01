import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Met les-tabbladen is elke ##-sectie van een pagina een scherm (december
// 2026; zie de root-CLAUDE.md, Les-tabbladen). Een pagina die in haar geheel
// op één scherm past, heeft geen tabbladen (`lesTabs: { eenScherm: true }`),
// net als in de editor-cursus, en een inleiding van twee alinea's opent het
// scherm erna als dat past (`volScherm`). Deze test leest elke pagina zoals de
// build hem in schermen verdeelt.

const require = createRequire(import.meta.url);
const GEDEELD = '../../../../../packages/shared/plugins';
const { schermenVan } = require(`${GEDEELD}/les-schermen.js`);
const { mdxParser } = require(`${GEDEELD}/werkvormen.js`);

type Blok = { soort: string; tekst: string };
type Scherm = { tab: string; naam: string; blokken: Blok[] };

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const DOCS = join(SITE, 'docs');
const bestanden = (map: string): string[] =>
  readdirSync(map, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory()
      ? bestanden(join(map, f.name))
      : /\.mdx?$/.test(f.name)
        ? [join(map, f.name)]
        : [],
  );
const paginas = bestanden(DOCS).map((pad) => ({
  naam: relative(DOCS, pad),
  bron: readFileSync(pad, 'utf8'),
}));
const parse = await mdxParser();
const schermen = (bron: string): Scherm[] =>
  /^les_tabs: false$/m.test(bron)
    ? []
    : schermenVan(bron, parse, {
        velden: ['WokwiSimulator'],
        eenScherm: true,
        stapNaam: true,
        volScherm: true,
      });
const isTeZien = (b: Blok) => b.soort !== 'tekst' && b.soort !== 'antwoord';
// "Plak de code hierboven" wijst naar code of een plaatje. Het veld van de
// simulator is een kaart met een knop: in Je eerste blink stond de tip onder
// die kaart, en de code op het scherm ervoor.
const isBovenTeZien = (b: Blok) => b.soort === 'code' || b.soort === 'plaatje';

describe('de schermen van embedded', () => {
  it('de cursus kiest voor één scherm waar een pagina past, en volle schermen', () => {
    expect(readFileSync(join(SITE, 'docusaurus.config.ts'), 'utf8')).toMatch(
      /lesTabs: \{ eenScherm: true, stapNaam: true, volScherm: true \}/,
    );
  });

  it('naslag heeft geen tabbladen: Er gaat iets mis en Voor de docent', () => {
    // Daar zoek je met Ctrl+F, en dat vindt geen tekst in een tabblad dat
    // dicht staat.
    const naslag = paginas.filter((p) => /^(er-gaat-iets-mis|voor-de-docent)\//.test(p.naam));
    expect(naslag.length).toBe(9);
    for (const p of naslag) expect(p.bron, p.naam).toMatch(/^les_tabs: false$/m);
  });

  it('"hieronder" en "hierboven" wijzen naar iets in hetzelfde scherm', () => {
    const fout: string[] = [];
    for (const p of paginas) {
      for (const s of schermen(p.bron)) {
        s.blokken.forEach((b, i) => {
          if (b.soort !== 'tekst') return;
          if (
            /\b(hieronder|onderstaande?)\b/i.test(b.tekst) &&
            !s.blokken.slice(i + 1).some(isTeZien)
          )
            fout.push(`${p.naam} | ${s.naam}: ${b.tekst.slice(0, 80)}`);
          if (
            /\b(hierboven|bovenstaande?)\b/i.test(b.tekst) &&
            !s.blokken.slice(0, i).some(isBovenTeZien)
          )
            fout.push(`${p.naam} | ${s.naam}: ${b.tekst.slice(0, 80)}`);
        });
      }
    }
    expect(fout).toEqual([]);
  });

  it('elk scherm heeft een eigen naam, en geen stap heet De basis', () => {
    const fout: string[] = [];
    for (const p of paginas) {
      const namen = schermen(p.bron).map((s) => s.naam);
      const dubbel = namen.filter((n, i) => namen.indexOf(n) !== i);
      if (dubbel.length) fout.push(`${p.naam}: ${dubbel.join(', ')}`);
      for (const n of namen) if (/De basis$/.test(n)) fout.push(`${p.naam}: ${n}`);
    }
    expect(fout).toEqual([]);
  });

  it('een les eindigt niet met een regel naar de volgende les', () => {
    // Onderaan het laatste scherm staat de knop Volgende al. "Klaar? Bekijk
    // dan eerst … 1.2" en "In de volgende les installeer je het" zeiden
    // hetzelfde nog een keer (zie de root-CLAUDE.md; links-in-lestekst.test.ts
    // vangt alleen "Door naar").
    const volgorde = paginas
      .map((p) => {
        const map = p.naam.split('/')[0];
        const categorie = JSON.parse(readFileSync(join(DOCS, map, '_category_.json'), 'utf8'));
        const positie = Number(/^sidebar_position: (\d+)$/m.exec(p.bron)?.[1] ?? 0);
        return { ...p, sleutel: categorie.position * 1000 + positie };
      })
      .sort((a, b) => a.sleutel - b.sleutel);
    const fout: string[] = [];
    volgorde.forEach((p, i) => {
      if (/^les_tabs: false$/m.test(p.bron)) return;
      const slot =
        p.bron
          .trim()
          .split(/\n\s*\n/)
          .at(-1) ?? '';
      if (/^(<|:::|```|\||#|-|\d+\.)/.test(slot)) return;
      const volgende = volgorde[i + 1]?.naam.replace(/\.mdx?$/, '');
      if (
        /\bvolgende (les|pagina|hoofdstuk)\b/i.test(slot) ||
        (volgende && slot.includes(`site:embedded/docs/${volgende})`))
      )
        fout.push(`${p.naam}: ${slot.slice(0, 80)}`);
    });
    expect(fout).toEqual([]);
  });

  it('een controlevraag staat open, alleen het antwoord is dicht', () => {
    // Een vraag in een <summary> ziet de leerling alleen als regel om open te
    // klikken (schrijfgids §2: een vraag staat open).
    const fout: string[] = [];
    for (const p of paginas) {
      for (const [, sectie] of p.bron.matchAll(
        /^## Controlevraag\n([\s\S]*?)(?=^## |(?![\s\S]))/gm,
      )) {
        const voor = sectie.slice(0, sectie.indexOf('<details>')).trim();
        const summaries = [...sectie.matchAll(/<summary>(.*?)<\/summary>/g)].map((m) => m[1]);
        if (!voor || summaries.some((s) => s !== 'Antwoord')) fout.push(p.naam);
      }
    }
    expect(fout).toEqual([]);
  });

  it('staat er code vóór de simulator, dan is het het hele programma om te plakken', () => {
    // In 6.1 stond de kaart onder Hoe werkt dit?, bij een stukje van drie
    // regels, met "Probeer de code van De oplossing": de leerling ging terug om
    // te kopiëren en weer vooruit. Een simulator zonder code ervoor (bij de
    // opdrachten) valt hier buiten.
    const fout: string[] = [];
    for (const p of paginas) {
      for (const s of schermen(p.bron)) {
        s.blokken.forEach((b, i) => {
          if (b.soort !== 'veld') return;
          const code = s.blokken
            .slice(0, i)
            .filter((c) => c.soort === 'code')
            .at(-1);
          if (code && !/void setup\(\)[\s\S]*void loop\(\)/.test(code.tekst))
            fout.push(`${p.naam} | ${s.naam}`);
        });
      }
    }
    expect(fout).toEqual([]);
  });

  it('een programma in de les past op een scherm', () => {
    // Op 1280×720 laat een scherm zo'n twintig regels code zien. De
    // STM32-programma's van veertig regels (uart, spi, timers, ADC) stonden in
    // een vak dat schoof, met de helft in beeld. Zo'n programma staat nu in
    // functies, elk in een eigen stap. Een oplossing in een uitklapblok telt
    // niet: die schuift in zijn eigen vak.
    const fout: string[] = [];
    for (const p of paginas) {
      if (/^les_tabs: false$/m.test(p.bron)) continue;
      const zonderUitklap = p.bron.replace(/<details>[\s\S]*?<\/details>/g, '');
      for (const [, code] of zonderUitklap.matchAll(/^```[^\n]*\n([\s\S]*?)^```/gm)) {
        const regels = code.trimEnd().split('\n').length;
        if (regels > 24) fout.push(`${p.naam}: ${regels} regels`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('Uploaden: de koop-tip staat bij de keuze, en Upload mislukt ook bij de ST-Link', () => {
    // De tip "Twijfel je? Koop een ST-Link" stond op de stap Uploaden, die
    // alleen leest wie er al een heeft; de link naar Upload mislukt stond
    // alleen bij Zonder ST-Link.
    const bron = paginas.find((p) => p.naam === 'stm32-intro/uploaden.md')?.bron ?? '';
    const lijst = schermen(bron);
    const tekst = (naam: string) =>
      lijst
        .filter((s) => s.naam === naam)
        .flatMap((s) => s.blokken.map((b) => b.tekst))
        .join(' ');
    expect(tekst(lijst[0]?.naam ?? '')).toMatch(/Koop dan een goedkope/);
    expect(tekst('Met een ST-Link › Uploaden')).toMatch(/Upload mislukt/);
  });

  it('wat de docentenhandleiding belooft, gebeurt: een korte pagina heeft geen tabbladen', () => {
    // De handleiding en de config beloofden het, en het gold voor geen enkele
    // pagina. Nu staan de korte uitleg-schermen samen (#### in plaats van ##),
    // en passen jouw-project/intro en waarom-platformio op één scherm.
    const docenten = readFileSync(join(SITE, 'src/pages/docenten.mdx'), 'utf8');
    const zonder = paginas.filter(
      (p) => !/^les_tabs: false$/m.test(p.bron) && schermen(p.bron).length === 0,
    );
    if (/op één scherm past, heeft er geen/.test(docenten))
      expect(zonder.map((p) => p.naam).length).toBeGreaterThan(0);
  });

  it('Voor de docent schrijft niet voor hoe je lesgeeft, en de handleiding linkt ernaar', () => {
    // Schrijfgids §15. Didactiek gaf lesadvies ("Stuur leerlingen eerst naar
    // de tip", "markeer het als verrijking") en zei dat elke les met een
    // voorspelvraag begint; dat deden er twee.
    const didactiek = paginas.find((p) => p.naam === 'voor-de-docent/didactiek.md')?.bron ?? '';
    expect(didactiek).not.toMatch(/\b(stuur|markeer|beoordeel|bespreek)\b/i);
    expect(didactiek).not.toMatch(/Elke lespagina/);
    const voorspel = paginas.filter((p) => /^## Voorspel/m.test(p.bron)).length;
    expect(didactiek).toMatch(new RegExp(`in ${['twee', 'drie', 'vier'][voorspel - 2]} lessen`));
    expect(readFileSync(join(SITE, 'src/pages/docenten.mdx'), 'utf8')).toMatch(
      /site:embedded\/docs\/voor-de-docent\/didactiek/,
    );
  });

  it('alternatieven zijn geen tabbladen: de andere manieren staan in een uitklapblok', () => {
    // Uploaden had Manier 1, 2 en 3 als tabbladen, en de knop Volgende liet
    // een leerling met een ST-Link langs twee manieren lopen die niet de
    // zijne zijn (schrijfgids §2).
    const fout = paginas.filter((p) => /^## Manier \d/m.test(p.bron)).map((p) => p.naam);
    expect(fout).toEqual([]);
  });
});
