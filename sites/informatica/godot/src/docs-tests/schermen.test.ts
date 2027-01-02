import { leesCursus, waar } from '@coderius/shared/testhulp/cursus';
import { describe, expect, it } from 'vitest';

// Wat bij deze cursus hoort: staptabbladen met een naam in plaats van een
// nummer, en het script tot nu toe. De regels voor elk scherm van elke cursus
// staan in packages/shared/elk-scherm.test.ts.

const { lessen, schermen } = leesCursus('godot');

describe('elk scherm van een les staat op zichzelf', () => {
  it('een scherm begint niet met een telling die op een ander scherm begon', () => {
    // In Fouten zoeken openden twee stappen met "De tweede is …" en "Het derde
    // geval". Ook als het scherm met een lijst begint.
    const TELT_DOOR = /^(De (tweede|derde|vierde)|Het (tweede|derde|vierde)|In plaats van)\b/;
    const fout = lessen.flatMap((les) =>
      les.schermen
        .slice(1)
        .filter((s) => ['tekst', 'lijst'].includes(s.blokken[0]?.soort))
        .filter((s) => TELT_DOOR.test(s.blokken[0].tekst.trim()))
        .map((s) => waar(s, s.blokken[0].tekst)),
    );
    expect(fout).toEqual([]);
  });

  it('een staptabblad heet naar wat de leerling er doet, kort en zonder nummer', () => {
    // De opdrachtgever: "de namen van de tabjes moeten echt nuttig zijn,
    // zodat leerlingen weten waar ze moeten klikken". De rij was
    // "Stap 1 | Stap 2 | Stap 3 | Stap 4 | Stap 5", of "Stap 1 | 2 | 3 | 4".
    // Een staptabblad is `## Stap N: <naam>`; in de rij staat de naam.
    const fout: string[] = [];
    for (const les of lessen) {
      const koppen = [...les.bron.matchAll(/^## (Stap\b[^\n]*)$/gm)].map((m) =>
        m[1].replace(/\s*\\\{#[\w-]+\}\s*$/, ''),
      );
      koppen.forEach((kop, i) => {
        const m = /^Stap (\d+): (.+)$/.exec(kop);
        if (!m) {
          fout.push(`${les.naam}: "${kop}" heeft geen naam na de dubbele punt`);
          return;
        }
        if (Number(m[1]) !== i + 1) fout.push(`${les.naam}: "${kop}" is stap ${i + 1} van de les`);
        const naam = m[2].replace(/`/g, '');
        if (naam.length > 22) fout.push(`${les.naam}: "${naam}" is langer dan 22 tekens`);
      });
    }
    expect(fout).toEqual([]);
    expect(schermen.filter((s) => /^(Stap \d+|\d+)$/.test(s.tab)).map((s) => s.les)).toEqual([]);
  });

  it('de lestekst noemt geen stapnummer', () => {
    // Het nummer van een stap staat alleen nog in de bron. "Begin met de
    // waarden uit Stap 5" wijst dus naar iets dat de leerling niet ziet:
    // noem het tabblad bij zijn naam ("uit Camera instellen").
    const fout: string[] = [];
    for (const les of lessen) {
      let inCode = false;
      for (const regel of les.bron.split('\n')) {
        if (regel.startsWith('```')) inCode = !inCode;
        if (inCode || regel.startsWith('#')) continue;
        if (/\b[Ss]tap \d+\b/.test(regel)) fout.push(`${les.naam}: ${regel.trim().slice(0, 80)}`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('het script tot nu toe staat er direct, niet in een uitklapblok', () => {
    // Het tabblad is zelf al de klik: met "Klik hier om te vergelijken"
    // erin was het scherm leeg tot de tweede klik. Gelezen zoals de build het
    // tabblad maakt, dus ook met een vast id achter de kop of een zin ervoor:
    // het eerste dat er te zien is, is code.
    const SCRIPT = /^Je (script tot nu toe|complete script)$/;
    const tabs = schermen.filter((s) => SCRIPT.test(s.tab));
    expect(tabs.length).toBeGreaterThan(5);
    const fout = tabs
      .filter((s, i) => s.tab !== tabs[i - 1]?.tab || s.les !== tabs[i - 1]?.les)
      .filter((s) => s.blokken.find((b) => b.soort !== 'tekst')?.soort !== 'code')
      .map((s) => `${s.les} | ${s.naam}`);
    expect(fout).toEqual([]);
  });
});
