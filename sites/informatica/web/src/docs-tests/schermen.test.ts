import { leesCursus } from '@coderius/shared/testhulp/cursus';
import { describe, expect, it } from 'vitest';

// Wat bij deze cursus hoort: Predict gaat over de startcode, en het oefenveld
// heet overal hetzelfde. De regels voor elk scherm van elke cursus staan in
// packages/shared/elk-scherm.test.ts.

const { lessen, schermen } = leesCursus('web');

/** De startcode van de oefenvelden van een les, regel voor regel. */
function startRegels(bron: string): string[] {
  return (
    [...bron.matchAll(/export const start\w* = `([\s\S]*?)`;/g)]
      // In de bron staat de code in een template literal: `\\n` is daar `\n`.
      .flatMap((m) => m[1].replace(/\\([\\`$])/g, '$1').split('\n'))
      .map((regel) => regel.trim())
  );
}

describe('elk scherm van een les staat op zichzelf', () => {
  it('wie de startcode noemt, heeft hem in beeld: in een oefenveld, of in Predict', () => {
    // Een willekeurig codeblok is niet genoeg: loops noemde "de CSS-regel in
    // de startcode" naast een fragment zonder CSS.
    const fout = schermen
      .filter((s) => s.blokken.some((b) => b.soort === 'tekst' && /\bstartcode\b/i.test(b.tekst)))
      .filter((s) => s.tab !== 'Predict' && !s.blokken.some((b) => b.soort === 'veld'))
      .map((s) => `${s.les} | ${s.naam}`);
    expect(fout).toEqual([]);
  });

  it('Predict gaat over de startcode van het oefenveld', () => {
    // De leerling voorspelt, en draait daarna in het veld dezelfde code om te
    // zien of het klopte. In twaalf lessen ging Predict over een los
    // fragment (een loop met "Ronde 0, 1, 2") en stond in het veld iets
    // anders (de tafel van 5): er viel niets na te kijken. De code staat er
    // nu twee keer; verandert de startcode, dan moet Predict mee.
    const fout: string[] = [];
    const predicts = schermen.filter((s) => s.tab === 'Predict');
    for (const s of predicts) {
      const les = lessen.find((l) => l.naam === s.les);
      const start = startRegels(les?.bron ?? '');
      // Alleen wat vóór het antwoord staat: dat is wat de leerling voorspelt.
      const einde = s.blokken.findIndex((b) => b.soort === 'antwoord');
      const regels = s.blokken
        .slice(0, einde < 0 ? undefined : einde)
        .filter((b) => b.soort === 'code')
        .flatMap((b) => b.tekst.split('\n'))
        .map((regel) => regel.trim())
        .filter(Boolean);
      if (regels.length === 0) fout.push(`${s.les}: Predict toont geen code`);
      for (const regel of regels)
        if (!start.includes(regel)) fout.push(`${s.les}: niet in de startcode: ${regel}`);
    }
    expect(fout).toEqual([]);
    expect(predicts.length).toBeGreaterThanOrEqual(30);
  });

  it('noemt het oefenveld en zijn onderdelen overal hetzelfde', () => {
    // In het veld staat "Voorbeeld" en "Console". De lessen zeiden ook
    // "preview", "de editor" en "het consolepanel".
    const anders = /\b(preview|consolepanel|de editor)\b/i;
    const fout = schermen.flatMap((s) =>
      s.blokken
        .filter((b) => b.soort === 'tekst' && anders.test(b.tekst))
        .map((b) => `${s.les} | ${s.naam}: ${b.tekst.slice(0, 80)}`),
    );
    expect(fout).toEqual([]);
  });

  it('een bestand in het oefenveld heet geen tab of tabblad', () => {
    // De onderdelen van de les zijn nu tabbladen. "Bekijk de startcode in
    // beide tabbladen" kon de tabbladen van de les betekenen, of index.html
    // en script.js in het veld.
    const bestand = '(?:index\\.html|style\\.css|script\\.js)';
    const patroon = new RegExp(
      `${bestand}\\*{0,2}[- ]\\*{0,2}tab(?:blad)?\\b|tab(?:blad)? \\*{0,2}${bestand}|beide tabbladen`,
      'i',
    );
    const fout = lessen.flatMap((les) =>
      les.bron
        .split('\n')
        .filter((regel) => patroon.test(regel))
        .map((regel) => `${les.naam}: ${regel.slice(0, 90)}`),
    );
    expect(fout).toEqual([]);
  });
});
