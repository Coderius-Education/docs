import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// De balk boven de code blijft één regel. Met de knop Aa erbij stond het label
// "Probeer het zelf" op twee regels zodra de oplossing naast de code open
// ging: de balk werd 17 pixels hoger, en in vijf opdrachten van python
// (14f.2, 15e.1, 15f.1, 15f.2, 15h.2) paste het scherm niet meer. Dat ziet
// alleen het meetscript (meet-les-tabs.mjs --klik); hier staat de regel.

const css = readFileSync(new URL('./styles.module.css', import.meta.url), 'utf8');
const regel = (klasse: string) => css.split(`\n${klasse} {`)[1]?.split('}')[0] ?? '';

describe('de balk van het oefenveld', () => {
  it('het label kort in en breekt niet af', () => {
    expect(regel('.label')).toContain('white-space: nowrap');
    expect(regel('.label')).toContain('text-overflow: ellipsis');
  });
  it('eerst het label, dan pas de knoppen', () => {
    // Krimpen gaat naar verhouding: met krimpende knoppen (flex-shrink 100
    // tegen 1) brak de laatste al af bij een halve pixel te weinig, en waren
    // tien metingen 25 tot 58 pixels te lang. De knoppen krimpen dus niet, en
    // zijn hooguit de balk breed; het label mag tot niets inkorten (met een
    // gereserveerde breedte braken ze in vier opdrachten toch af).
    expect(regel('.label')).toContain('min-width: 0');
    expect(regel('.buttons')).toContain('flex: none');
    expect(regel('.buttons')).toContain('max-width: 100%');
    expect(regel('.buttons')).toContain('flex-wrap: wrap');
    expect(regel('.toolbar')).not.toContain('flex-wrap: wrap');
  });
  it('de knop Aa staat er niet zolang de tip of oplossing open staat', () => {
    // Daar is de codekolom soms smaller dan de knoppen samen; met Aa erbij
    // waren vier metingen 25 pixels te lang (16f.2, 15j.2, 15k.1).
    const bron = readFileSync(new URL('./index.tsx', import.meta.url), 'utf8');
    expect(bron).toContain("{(!hulp || weergave === 'uitvoer') && (");
  });
  it('in een heel smalle balk valt het label weg en passen de knoppen op één regel', () => {
    expect(css).toContain('container-type: inline-size');
    // Tot 420: ook de balk op een telefoon (zo'n 360 pixels), waar de knoppen
    // na het laden van Python anders afbraken.
    const smal = css.split('@container (max-width: 420px)')[1] ?? '';
    expect(smal).toMatch(/\.label \{\s*display: none/);
    expect(smal).toMatch(/\.buttons > button \{\s*padding-inline: 0\.4rem/);
  });
});
