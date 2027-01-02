import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { leesCursus } from '@coderius/shared/testhulp/cursus';
import { describe, expect, it } from 'vitest';

// Deze cursus bestaat uit korte stappen: een pagina die in haar geheel op één
// scherm past, heeft daarom geen tabbladen (`lesTabs: { eenScherm: true }`), en
// Wat je nu ziet staat onder de stap waar het bij hoort. Hier staat wat daarbij
// hoort; de regels voor elk scherm van elke cursus staan in
// packages/shared/elk-scherm.test.ts.

const { map: SITE, lessen: paginas } = leesCursus('editor');

describe('de schermen van de editor-cursus', () => {
  it('een deel van de pagina’s heeft tabbladen, een deel is één scherm', () => {
    const met = paginas.filter((p) => p.schermen.length > 0);
    expect(paginas.length).toBeGreaterThan(70);
    expect(met.length).toBeGreaterThan(20);
    expect(met.length).toBeLessThan(paginas.length - 30);
  });

  it('een korte stap is één scherm, met Wat je nu ziet onder de tekst', () => {
    // Drie stappen van een paar regels: als ze weer tabbladen krijgen, is de
    // schatting in plugins/les-tabs.js (pastOpEenScherm) verschoven.
    for (const naam of [
      'git/vscode/stap-5-stagen.md',
      'git/vscode/stap-7-tweede-commit.md',
      'python/stap-1-projectmap.md',
    ]) {
      const pagina = paginas.find((p) => p.naam === naam);
      expect(pagina?.bron, naam).toMatch(/^## Wat je nu ziet$/m);
      expect(pagina?.schermen, naam).toEqual([]);
    }
  });

  it('elke stap van Git basis heeft één simulator, en die past zich aan het scherm aan', () => {
    const stappen = paginas.filter((p) => /^git\/basis\/stap-\d/.test(p.naam));
    expect(stappen).toHaveLength(7);
    for (const p of stappen) expect(p.bron.match(/<GitSimulator /g) ?? [], p.naam).toHaveLength(1);
    // De uitvoer van de terminal krijgt de hoogte die op het scherm
    // overblijft; of de stap dan past, meet scripts/meet-les-tabs.mjs.
    const bron = readFileSync(join(SITE, 'src/components/GitSimulator/index.tsx'), 'utf8');
    expect(bron).toMatch(/pasHoogte\(/);
    // Een vaste hoogte, geen grootste: de stap is dan na het typen even
    // lang als bij het openen.
    expect(bron).toMatch(
      /style=\{maxUitvoer \? \{ height: `\$\{maxUitvoer\}px`, flex: 'none' \} : undefined\}/,
    );
  });

  it('een tabblad van GitHub of VS Code heet zo, op elke pagina', () => {
    // De les heeft nu zelf tabbladen: "ga naar het tabblad Code bovenaan" en
    // "in de tab bovenaan staat hello.txt" wezen daardoor naar twee dingen.
    // Eerst keek deze test alleen naar de pull-request-stappen en alleen naar
    // het woord tabblad; "de tab" in git/vscode glipte erdoor. Een pagina die
    // nu één scherm is, kan morgen tabbladen krijgen, dus die telt ook mee.
    // De Tab-toets (met een hoofdletter) is iets anders.
    const fout: string[] = [];
    for (const p of paginas) {
      if (/^les_tabs: false$/m.test(p.bron)) continue;
      for (const regel of p.bron.split('\n')) {
        if (!/\b(tab|[Tt]abblad(en)?)\b/.test(regel)) continue;
        if (!/GitHub|github\.com|VS Code/.test(regel))
          fout.push(`${p.naam}: ${regel.slice(0, 80)}`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('een genummerde lijst loopt niet door over een tabblad of stap', () => {
    // In git/vscode/stap-2 begon het tabblad Maak een bestand met "3.": de
    // lijst liep door over drie tabbladen, en de leerling zocht 1 en 2. Na
    // een `##` of `###` begint een lijst dus weer bij 1. Binnen één scherm mag
    // hij doorlopen na een codeblok of een alinea.
    const fout: string[] = [];
    for (const p of paginas) {
      if (p.schermen.length === 0) continue;
      let kop = '';
      let inCode = false;
      let lijstGezien = false;
      for (const regel of p.bron.split('\n')) {
        if (/^\s*```/.test(regel)) inCode = !inCode;
        if (inCode) continue;
        if (/^#{2,3} /.test(regel)) {
          kop = regel;
          lijstGezien = false;
          continue;
        }
        const nummer = /^(\d+)\. /.exec(regel)?.[1];
        if (!nummer || !kop || lijstGezien) continue;
        lijstGezien = true;
        if (nummer !== '1') fout.push(`${p.naam} | ${kop}: begint met ${nummer}.`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('een kop dekt wat eronder staat: Fetch (Prune) staat onder een kop over opruimen', () => {
    // In Pull request stap 5 stond Fetch (Prune) als stap 4 onder "Verwijder
    // de lokale feature-branch", terwijl hij de kopie van de branch van GitHub
    // opruimt. Een kop is ook het label van een tabblad en een adres: hij
    // zegt wat de leerling daar doet.
    const fout: string[] = [];
    let gevonden = 0;
    for (const p of paginas) {
      for (const sectie of p.bron.split(/^(?=## )/m)) {
        if (!/^\d+\. .*`Git: Fetch \(Prune\)`/m.test(sectie)) continue;
        gevonden++;
        const kop = sectie.split('\n')[0];
        if (!/\b(ruim|opruimen)\b/i.test(kop) || /\blokale\b/i.test(kop))
          fout.push(`${p.naam}: ${kop}`);
      }
    }
    expect(gevonden).toBeGreaterThan(0);
    expect(fout).toEqual([]);
  });

  it('de knoppen van een merge conflict staan vet, op elke pagina', () => {
    // Stap 4 van Branches zette ze vet, Er gaat iets mis niet: dezelfde
    // knop zag er op twee pagina's anders uit. De eerste keer dat een pagina
    // een knop noemt, staat hij vet, zoals elke knop van VS Code in de cursus.
    const KNOPPEN = [
      'Accept Current Change',
      'Accept Incoming Change',
      'Accept Both Changes',
      'Compare Changes',
    ];
    const fout: string[] = [];
    let gezien = 0;
    for (const p of paginas) {
      for (const knop of KNOPPEN) {
        const eerste = p.bron.indexOf(knop);
        if (eerste < 0) continue;
        gezien++;
        if (p.bron.slice(eerste - 2, eerste) !== '**') fout.push(`${p.naam}: ${knop}`);
      }
    }
    expect(gezien).toBeGreaterThanOrEqual(8);
    expect(fout).toEqual([]);
  });

  it('wat er op een ander systeem anders gaat, staat op het scherm met de stappen', () => {
    // In de python-tutorial stond "Op een Mac of Linux" (en "De keuze staat
    // niet in het menu") onder Wat je nu ziet: een tabblad verder dan de
    // stappen waar een Mac-leerling op vastliep. Zo'n blok staat vóór
    // `## Wat je nu ziet`, ook op een pagina die nu één scherm is.
    const fout: string[] = [];
    for (const p of paginas) {
      const na = p.bron.split(/^## Wat je nu ziet$/m)[1];
      if (na === undefined) continue;
      const tot = na.search(/^## /m);
      const controle = tot < 0 ? na : na.slice(0, tot);
      for (const m of controle.matchAll(/<summary>([^<]*)<\/summary>/g)) {
        if (/Mac|Linux|Windows|staat niet in het menu|geblokkeerd/.test(m[1]))
          fout.push(`${p.naam}: "${m[1]}" staat onder Wat je nu ziet`);
      }
    }
    expect(fout).toEqual([]);
    // En de python-tutorial heeft die blokken nog: Windows is de hoofdroute. Waar
    // een Mac anders is dan Linux, heeft hij een eigen blok (Op een Mac).
    const metBlok = paginas.filter(
      (p) =>
        /^python\/stap-/.test(p.naam) && /<summary>Op een Mac( of Linux)?<\/summary>/.test(p.bron),
    );
    expect(metBlok.length).toBeGreaterThanOrEqual(6);
  });
});
