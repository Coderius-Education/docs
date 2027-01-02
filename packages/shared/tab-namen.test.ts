import { describe, expect, it } from 'vitest';
import { leesCursussen } from './testhulp/cursus';

// De naam van een tabblad of stap zegt waar de leerling moet klikken
// (schrijfgids §2). In december 2026 telde een doorloop over alle cursussen
// met tabbladen 25 tabbladen die "Stap 1" of "Deel 2" heetten, 90 stappen die
// "De basis" heetten, en zo'n 650 opdrachten die in de rij alleen "Opdracht 2"
// waren. Deze test leest elke les zoals de build (les-schermen.js, met de
// keuzes uit de config van de cursus) en houdt de eerste twee weg.

const cursussen = leesCursussen();

describe('de naam van een tabblad of stap zegt wat erin staat', () => {
  it('leest de cursussen met tabbladen', () => {
    // Zonder cursussen zou elke test hieronder groen zijn.
    expect(cursussen.map((c) => c.id)).toEqual(
      expect.arrayContaining(['web', 'python', 'robotica', 'fullstack', 'algorithms', 'godot']),
    );
  });

  it('geen tabblad heet "Stap 1", "Deel 2", "Optie 1" of "Idee 3"', () => {
    // Met `stapNaam` heet `## Stap 2: Stoppen gaat voor` in de rij naar wat na
    // de dubbele punt staat; een tabblad zonder naam krijgt er een in de bron.
    // Zonder `stapNaam` is het label het stuk vóór de dubbele punt: in embedded
    // stond er "Idee 1 | Idee 2 | Idee 3 | Idee 4" en "Optie 1 | Optie 2", en
    // "Reactiespel" en "alleen de simulator" stonden nergens in de rij.
    const fout = cursussen.flatMap((c) =>
      c.lessen.flatMap((les) =>
        [...new Set(les.schermen.map((s) => s.opTab))]
          .filter((op) => /^(Stap|Deel|Optie|Idee) \d+[a-z]?$/.test(op))
          .map((op) => `${c.id}/${les.naam}: ${op}`),
      ),
    );
    expect(fout).toEqual([]);
  });

  it('geen stap heet De basis', () => {
    // Wat vóór de eerste `###` van een sectie staat, wordt een stap die De
    // basis heet. Begin zo'n sectie, of de uitleg vóór de eerste `##`, met een
    // `###` die zegt waar het over gaat.
    const fout = cursussen.flatMap((c) =>
      c.lessen.flatMap((les) =>
        les.schermen
          .filter((s) => s.naam.endsWith(' › De basis'))
          .map((s) => `${c.id}/${les.naam}: ${s.naam}`),
      ),
    );
    expect(fout).toEqual([]);
  });

  it('de tekst noemt een staptabblad bij zijn naam, niet bij zijn nummer', () => {
    // `## Stap 2: Van getal naar kleur` heet in de rij "Van getal naar kleur";
    // "zie je in Stap 2" zei dan niet waar je moest klikken.
    const fout = cursussen
      .filter((c) => c.opties.stapNaam)
      .flatMap((c) =>
        c.lessen
          .filter((les) => /^## Stap \d+: /m.test(les.bron))
          .flatMap((les) => {
            let inCode = false;
            return les.bron.split('\n').flatMap((regel) => {
              if (/^\s*```/.test(regel)) inCode = !inCode;
              if (inCode || /^#/.test(regel) || /alt=/.test(regel)) return [];
              return /\b[Ss]tap \d+\b/.test(regel)
                ? [`${c.id}/${les.naam}: ${regel.slice(0, 80)}`]
                : [];
            });
          }),
      );
    expect(fout).toEqual([]);
  });
});
