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
    // Krimpen gaat naar verhouding van flex-shrink: 100 tegen 1 laat het
    // label eerst inkorten. Breken de knoppen af, dan binnen hun eigen rij.
    expect(regel('.label')).toContain('flex: 0 100 auto');
    expect(regel('.buttons')).toContain('flex: 0 1 auto');
    expect(regel('.buttons')).toContain('flex-wrap: wrap');
    expect(regel('.toolbar')).not.toContain('flex-wrap: wrap');
  });
});
