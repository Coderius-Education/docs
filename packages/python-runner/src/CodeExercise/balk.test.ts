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
    expect(regel('.label')).toContain('min-width: 0');
    expect(regel('.label')).toContain('text-overflow: ellipsis');
  });
  it('de knoppen houden hun breedte', () => {
    expect(regel('.buttons')).toContain('flex: none');
  });
});
