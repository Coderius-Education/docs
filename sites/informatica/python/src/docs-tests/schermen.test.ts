import { leesCursus } from '@coderius/shared/testhulp/cursus';
import { describe, expect, it } from 'vitest';

// Wat bij deze cursus hoort: hoe een project van stap tot stap doorgaat, en waar
// een tip staat. De regels voor elk scherm van elke cursus staan in
// packages/shared/elk-scherm.test.ts.

const { lessen, schermen } = leesCursus('python');

describe('elk scherm van een les staat op zichzelf', () => {
  it('"Kopieer je programma" staat op het scherm met het oefenveld', () => {
    // De volgende stap begint met een leeg veld. In veertig projectstappen stond de zin op het
    // laatste tabblad, Er gaat iets mis, waar geen veld staat: wie daar las
    // dat hij moest kopiëren, moest eerst terug naar zijn programma.
    const fout = schermen
      .filter((s) =>
        s.blokken.some((b) => b.soort === 'tekst' && /Kopieer je programma voordat/.test(b.tekst)),
      )
      .filter((s) => !s.blokken.some((b) => b.soort === 'veld'))
      .map((s) => `${s.les} | ${s.naam}`);
    expect(fout).toEqual([]);
  });

  it('gegevens om te kopiëren komen na het plakken van je eigen programma', () => {
    // Een leerling heeft één klembord. Stond de lijst om te kopiëren op het
    // scherm vóór "Plak je programma uit stap 3", dan was zijn programma weg
    // op het moment dat hij het wilde plakken (zes projectstappen).
    const KOPIEER = /Kopieer (daarna )?(dit|deze)\b/;
    const PLAK = /Plak je programma/;
    const fout: string[] = [];
    for (const les of lessen) {
      // Alleen in een stap waar de leerling een eerder programma plakt.
      if (!les.schermen.some((s) => s.blokken.some((b) => PLAK.test(b.tekst)))) continue;
      for (const s of les.schermen) {
        const i = s.blokken.findIndex((b) => b.soort === 'tekst' && KOPIEER.test(b.tekst));
        if (i < 0) continue;
        const zin = s.blokken[i].tekst;
        const eerst =
          PLAK.test(zin.slice(0, zin.search(KOPIEER))) ||
          s.blokken.slice(0, i).some((b) => b.soort === 'tekst' && PLAK.test(b.tekst));
        if (!eerst) fout.push(`${s.les} | ${s.naam}`);
      }
    }
    expect(fout).toEqual([]);
    // De regel is niet leeg: zes stappen laten gegevens kopiëren.
    expect(
      schermen.filter((s) => s.blokken.some((b) => b.soort === 'tekst' && KOPIEER.test(b.tekst)))
        .length,
    ).toBeGreaterThanOrEqual(6);
  });

  it('geen zin wijst naar een plek op "de pagina"', () => {
    // Een les is geen pagina meer waar iets bovenaan of onderaan staat.
    const fout: string[] = [];
    for (const s of schermen) {
      for (const b of s.blokken) {
        if (
          b.soort === 'tekst' &&
          /\b(bovenaan|onderaan|verderop op) (deze|de) pagina\b/i.test(b.tekst)
        )
          fout.push(`${s.les} | ${s.naam}: ${b.tekst.slice(0, 80)}`);
      }
    }
    expect(fout).toEqual([]);
  });

  it('de tip "Eerst op papier" staat niet tussen de fouten', () => {
    // Hij stond vlak voor de eerste opdracht, en dat was in zes lessen de
    // laatste stap van Er gaat iets mis: een werkvorm om mee te beginnen
    // onder een foutmelding.
    const fout = schermen
      .filter((s) => s.tab === 'Er gaat iets mis')
      .filter((s) => s.blokken.some((b) => b.soort === 'tekst' && b.tekst === 'Eerst op papier'))
      .map((s) => `${s.les} | ${s.naam}`);
    expect(fout).toEqual([]);
  });

  it('een stap verwijst niet naar "het plaatje van stap N": dat staat op een andere pagina', () => {
    // "Op het plaatje van stap 4" stond in stap 6 van de schildpaddenrace,
    // en het plaatje stond in stap 4. Laat het plaatje zien, of noem waar het
    // staat.
    const fout = lessen.flatMap((les) =>
      les.schermen.flatMap((s) =>
        s.blokken
          .filter(
            (b) => b.soort === 'tekst' && /\bhet plaatje (van|uit|bij) stap \d/i.test(b.tekst),
          )
          .filter(() => !s.blokken.some((b) => b.soort === 'plaatje'))
          .map((b) => `${s.les} | ${s.naam}: ${b.tekst.slice(0, 60)}`),
      ),
    );
    expect(fout).toEqual([]);
  });
});
