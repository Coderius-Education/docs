import { describe, expect, it } from 'vitest';
import { isVerouderd } from './verouderd';

// "Je code is veranderd" in het paneel API stond er ook na typen en
// terugdraaien: de editor vergeleek het object met de bestanden, en dat is na
// elke toets een nieuw object.
describe('isVerouderd', () => {
  const gedraaid = { 'main.py': 'print(1)\n', 'templates/index.html': '<h1>Hoi</h1>' };

  it('zonder run is er niets verouderd', () => {
    expect(isVerouderd(null, gedraaid)).toBe(false);
    expect(isVerouderd(gedraaid, null)).toBe(false);
  });

  it('dezelfde inhoud in een nieuw object is niet veranderd', () => {
    expect(isVerouderd(gedraaid, { ...gedraaid })).toBe(false);
  });

  it('een andere regel, een nieuw bestand of een bestand minder is veranderd', () => {
    expect(isVerouderd(gedraaid, { ...gedraaid, 'main.py': 'print(2)\n' })).toBe(true);
    expect(isVerouderd(gedraaid, { ...gedraaid, 'extra.py': '' })).toBe(true);
    expect(isVerouderd(gedraaid, { 'main.py': 'print(1)\n' })).toBe(true);
    // Hernoemd: even veel bestanden, een andere naam.
    expect(isVerouderd(gedraaid, { 'main.py': 'print(1)\n', 'index.html': '<h1>Hoi</h1>' })).toBe(
      true,
    );
  });
});
