import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { gebrekenCheatsheet } from '../../../../../packages/shared/components/NaslagZoeker/controle';

// De cheatsheet heeft de zoeker van play, fullstack en linux (december 2026).
// Eerst was hij een rij losse blauwe kaarten met titels als "Koppen — h1 t/m h6", een
// inhoudsopgave met drie hoofdstukken en geen zoekveld. Nu is elk onderwerp een
// compacte rij met een vraag, en staat de code als label ernaast. De regels
// staan in gebrekenCheatsheet.

const tekst = readFileSync(
  fileURLToPath(new URL('../pages/cheatsheet.mdx', import.meta.url)),
  'utf8',
);

describe('de cheatsheet van web', () => {
  it('heeft de zoeker, en elk onderwerp is een vraag met de code als label', () => {
    expect(gebrekenCheatsheet(tekst)).toEqual([]);
  });
});
