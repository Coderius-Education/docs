import { describe, expect, it } from 'vitest';
import { isVerouderd, losseScripts } from './verouderd';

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

// Na Uitvoeren een regel in bezoeker.py veranderen gaf "Je code is
// veranderd. Druk op Uitvoeren": dan begon de app opnieuw, en de tellers van
// de limiet uit de les ook. Een los script hoort niet bij de app.
describe('een los script', () => {
  const app = {
    'main.py': 'from fastapi import FastAPI\nfrom rekenen import dubbel\n',
    'rekenen.py': 'def dubbel(x):\n    return 2 * x\n',
    'bezoeker.py': 'import httpx\nprint(httpx.get("http://127.0.0.1:8000/"))\n',
    'scripts/meet.py': 'import hulp\n',
    'scripts/hulp.py': 'X = 1\n',
  };

  it('is een .py-bestand dat niemand importeert, behalve het startbestand', () => {
    expect([...losseScripts(app, 'main.py')].sort()).toEqual(['bezoeker.py', 'scripts/meet.py']);
  });

  it('een wijziging in een los script maakt de app niet verouderd', () => {
    expect(isVerouderd(app, { ...app, 'bezoeker.py': 'print(1)\n' }, 'main.py')).toBe(false);
    expect(isVerouderd(app, { ...app, 'nieuw.py': 'print(1)\n' }, 'main.py')).toBe(false);
  });

  it('een wijziging in wat de app importeert wel', () => {
    expect(
      isVerouderd(app, { ...app, 'rekenen.py': 'def dubbel(x):\n    return x\n' }, 'main.py'),
    ).toBe(true);
    expect(isVerouderd(app, { ...app, 'main.py': '' }, 'main.py')).toBe(true);
    // Een script dat een ander script importeert, maakt dat geen los script.
    expect(isVerouderd(app, { ...app, 'scripts/hulp.py': 'X = 2\n' }, 'main.py')).toBe(true);
  });
});

// Een tweede review: wat de eerste regel miste.
describe('een los script, de randgevallen', () => {
  it('een bestand in een pakket dat de app importeert, telt mee', () => {
    const app = {
      'main.py': 'from routers import boeken\nfrom . import hulp\nimport extra as e\n',
      'routers/__init__.py': '',
      'routers/boeken.py': 'X = 1\n',
      'hulp.py': 'Y = 1\n',
      'extra.py': 'Z = 1\n',
      'bezoeker.py': 'print(1)\n',
    };
    expect([...losseScripts(app, 'main.py')]).toEqual(['bezoeker.py']);
    expect(isVerouderd(app, { ...app, 'routers/boeken.py': 'X = 2\n' }, 'main.py')).toBe(true);
    expect(isVerouderd(app, { ...app, 'hulp.py': 'Y = 2\n' }, 'main.py')).toBe(true);
    expect(isVerouderd(app, { ...app, 'routers/__init__.py': 'A = 1\n' }, 'main.py')).toBe(true);
  });

  it('een los script weghalen of hernoemen maakt de app niet verouderd', () => {
    const app = { 'main.py': 'print(1)\n', 'bezoeker.py': 'print(2)\n' };
    expect(isVerouderd(app, { 'main.py': 'print(1)\n' }, 'main.py')).toBe(false);
    expect(isVerouderd(app, { 'main.py': 'print(1)\n', 'b2.py': 'print(2)\n' }, 'main.py')).toBe(
      false,
    );
  });
});
