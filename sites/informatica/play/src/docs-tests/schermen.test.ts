import { type Scherm, leesCursus } from '@coderius/shared/testhulp/cursus';
import { describe, expect, it } from 'vitest';

// Wat bij deze cursus hoort: de speeltuin, en stappen die bij hun naam genoemd
// worden. De regels voor elk scherm van elke cursus staan in
// packages/shared/elk-scherm.test.ts.

const { lessen, schermen } = leesCursus('play');
/** Wat de leerling ziet zonder iets open te klappen. */
const open = (s: Scherm) => {
  const tot = s.blokken.findIndex((b) => b.soort === 'antwoord');
  return tot < 0 ? s.blokken : s.blokken.slice(0, tot);
};

describe('elk scherm van een les staat op zichzelf', () => {
  it('een scherm is geen losse zin', () => {
    // Een sectie van één regel is geen scherm (schrijfgids §2): de leerling
    // klikt dan door voor een zin. Het laatste tabblad met uitbreidingen is
    // een lijst en telt niet.
    const fout = schermen
      .filter((s) => s.blokken.length === 1 && s.blokken[0].soort === 'tekst')
      .map((s) => `${s.les} | ${s.naam}: ${s.blokken[0].tekst.slice(0, 60)}`);
    expect(fout).toEqual([]);
  });

  it('de speeltuin staat op het scherm waar de tekst hem noemt', () => {
    // "Klik op de knop Speel in browser", "voer de code uit": dat kan alleen
    // als er op dat scherm een speeltuin staat, niet in een uitklapblok. In
    // hoofdstuk 10 (pygame-ce) is er geen speeltuin: daar draait de leerling
    // de code in zijn eigen editor.
    const NOEMT = /\b(Speel in browser|▶|de speeltuin hier|in de speeltuin)\b|▶/;
    const fout = schermen
      .filter((s) => !s.les.startsWith('pygame-ce/'))
      .filter((s) =>
        open(s).some((b) => ['tekst', 'lijst'].includes(b.soort) && NOEMT.test(b.tekst)),
      )
      .filter((s) => !open(s).some((b) => b.soort === 'veld'))
      .map((s) => `${s.les} | ${s.naam}`);
    expect(fout).toEqual([]);
  });

  it('"de stap X" en "het tabblad X" noemen een stap of tabblad van dezelfde les', () => {
    // Review november 2026: 3.4.c verwees naar "de stap Het spel stoppen",
    // maar na een splitsing smolt de uitleg samen tot één tabblad Uitleg en
    // bestond die stap niet meer; 1.7 en 4.3 noemden een stap een tabblad.
    const fout: string[] = [];
    for (const les of lessen) {
      const tabs = new Set(les.schermen.map((s) => s.tab.replace(/^\d+ /, '')));
      const stappen = new Set(
        les.schermen.map((s) => s.naam.split(' › ')[1]).filter((n): n is string => !!n),
      );
      const proza = les.bron.replace(/```[\s\S]*?```/g, '').replace(/code=\{`[\s\S]*?`\}/g, '');
      for (const m of proza.matchAll(/\b(de stap|het tabblad) ([A-Z`][^.,:;)\n]*)/g)) {
        const namen = m[1] === 'de stap' ? stappen : tabs;
        if (![...namen].some((n) => m[2].startsWith(n)))
          fout.push(`${les.naam} | ${m[1]} ${m[2]} (er is: ${[...namen].join(', ')})`);
      }
    }
    expect(fout).toEqual([]);
  });
});
