import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { gebrekenCheatsheet } from '../../../../../packages/shared/components/NaslagZoeker/controle';

// De cheatsheet heeft de zoeker van play, fullstack en linux (december 2026).
// Eerst was hij een rij losse kaarten met titels als "Basis code", twee grote
// waarschuwingen over bezette pinnen bovenaan en geen zoekveld; de
// waarschuwingen staan nu onder Bezette pinnen, waar een zoekopdracht "A4" ze vindt. Nu is elk onderwerp een
// compacte rij met een vraag, en staat de code als label ernaast. De regels
// staan in gebrekenCheatsheet.

const tekst = readFileSync(
  fileURLToPath(new URL('../pages/cheatsheet.md', import.meta.url)),
  'utf8',
);

describe('de cheatsheet van robotica', () => {
  it('heeft de zoeker, en elk onderwerp is een vraag met de code als label', () => {
    expect(
      gebrekenCheatsheet(tekst, { zonderLabel: ['Hoe zet ik de motoren helemaal uit?'] }),
    ).toEqual([]);
  });
});
