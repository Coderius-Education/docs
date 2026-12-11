import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { editorAdres } from '../theme/CodeBlock/adres';
import { getoond, isHeleApp, titelVan, zetStukIn } from './projecten';

// De link "Open in de editor" neemt de templates en bestanden mee die de route
// tot dan toe liet maken. Wat de leerling niet in zijn project zet (een
// kapotte versie onder Er gaat iets mis, een antwoord), telt niet mee.

describe('welke bestanden een les laat zien', () => {
  const les = [
    '# 4.2 Een formulier',
    '<Bestand pad="templates/groet.html" />',
    '```html',
    '<!DOCTYPE html>',
    '<p>{{ naam }}</p>',
    '```',
    '<details>',
    '<summary>Antwoord</summary>',
    '<Bestand pad="templates/antwoord.html" />',
    '```html',
    '<p>antwoord</p>',
    '```',
    '</details>',
    '<details><summary>Zo ziet je `templates/groet.html` er nu uit</summary>',
    '<Bestand pad="templates/groet.html" />',
    '```html',
    '<!DOCTYPE html>',
    '<p>Hoi {{ naam }}</p>',
    '```',
    '</details>',
    '## Er gaat iets mis',
    '<Bestand pad="templates/groet.html" />',
    '```html',
    '<p>{{ naam }</p>',
    '```',
    '## Opdrachten',
    '{/* bestand: static/js/app.js */}',
    '```js',
    'let x = 1;',
    '```',
  ].join('\n');

  it('telt de hoofdtekst en een uitklapblok Zo ziet je …, niet een antwoord, een fout of een opdracht', () => {
    expect(getoond(les).map((b) => [b.pad, b.hoofdtekst])).toEqual([
      ['templates/groet.html', true],
      ['templates/antwoord.html', false],
      ['templates/groet.html', true],
      ['templates/groet.html', false],
      ['static/js/app.js', false],
    ]);
  });

  it('een codeblok zonder pad erboven telt niet', () => {
    expect(getoond('Tekst\n```html\n<p>x</p>\n```\n')).toEqual([]);
  });
});

describe('een hele app', () => {
  it('heeft de import, de app en een endpoint', () => {
    const route = '\n@app.get("/")\ndef home():\n    return 1\n';
    expect(isHeleApp(`from fastapi import FastAPI\n\napp = FastAPI()\n${route}`)).toBe(true);
    expect(
      isHeleApp(`from fastapi import FastAPI, Form\napp = FastAPI(docs_url=None)\n${route}`),
    ).toBe(true);
    // De bovenkant van main.py is geen app (CSS in een eigen bestand: de link
    // startte een app zonder endpoints, en de les beloofde een blauwe kop).
    expect(isHeleApp('from fastapi import FastAPI\n\napp = FastAPI()\napp.mount("/s", x)\n')).toBe(
      false,
    );
    // Een regel die laat zien wat er verandert, of een losse endpoint.
    expect(isHeleApp('app = FastAPI(docs_url=None, redoc_url=None)\n')).toBe(false);
    expect(isHeleApp('@app.get("/")\ndef home():\n    return 1\n')).toBe(false);
  });

  it('de titel komt uit de kop van de les', () => {
    expect(titelVan('---\ntitle: x\n---\n# 2.1 HTML tonen {#html}\n')).toBe('2.1 HTML tonen');
    expect(titelVan('# Een `Form` lezen\n')).toBe('Een Form lezen');
  });
});

describe('een script uit Veiligheid', () => {
  // bezoeker.py en teller.py hebben geen marker: hun naam staat in de zin
  // erboven. De andere scripts hebben {/* bestand: … */}, vaak met
  // <CodeUitleg> ertussen, en die nam de naam eerst weg.
  const les = [
    'Maak naast `main.py` een bestand `bezoeker.py`:',
    '',
    '<CodeUitleg>',
    '',
    '```python showLineNumbers',
    'import httpx',
    '```',
    '',
    '</CodeUitleg>',
    '',
    'Een bezoeker die onthoudt. Maak',
    '`teller.py`:',
    '',
    '```python',
    'import httpx  # teller',
    '```',
    '',
    '{/* bestand: meet.py */}',
    '',
    '<CodeUitleg>',
    '',
    '```python showLineNumbers',
    'import time',
    '```',
    '',
    'Zet dit erbij in `bezoeker.py`:',
    '',
    '{/* erbij: bezoeker.py */}',
    '',
    '```python',
    'print("stuk")',
    '```',
    '',
    'Draai `meet.py` opnieuw:',
    '',
    '```python',
    'print("geen naam")',
    '```',
    '',
    '## Opdrachten',
    '',
    '<details><summary>Zo ziet je `main.py` er nu uit</summary>',
    '',
    '```python {2}',
    'from fastapi import FastAPI',
    'app = FastAPI()',
    '```',
    '',
    '</details>',
  ].join('\n');

  it('vindt de naam in de zin of de marker, niet bij een stuk of een zin zonder Maak', () => {
    // Een stuk (erbij) is geen eigen script: het gaat in het bestand dat het noemt.
    const scripts = getoond(les).filter((b) => !b.soort);
    expect(scripts.map((b) => [b.pad, b.hoofdtekst])).toEqual([
      ['bezoeker.py', true],
      ['teller.py', true],
      ['meet.py', true],
      ['main.py', true],
    ]);
  });

  it('het hele main.py na de les telt, ook onder de opdrachten', () => {
    const main = getoond(les).find((b) => b.pad === 'main.py');
    expect(main?.stand).toBe(true);
    expect(main?.code).toContain('app = FastAPI()');
  });
});

describe('een stuk van een script', () => {
  // Zoals src/gelukt/draai.py: de link had test_verwijderen.py zonder het stuk
  // van Sara, en gaf twee regels waar het groene blok er vier belooft.
  it('erbij, bovenaan en vervang', () => {
    expect(zetStukIn('a = 1\n', 'print(a)\n', 'erbij')).toBe('a = 1\n\nprint(a)\n');
    expect(zetStukIn('print(a)\n', 'a = 1\n', 'bovenaan')).toBe('a = 1\nprint(a)\n');
    const script = 'for s in x:\n    antwoord = alex.delete(f"/b/{s}")\n    print(antwoord)\n';
    expect(zetStukIn(script, '    antwoord = alex.delete(f"/b/{s}?naam=Sara")\n', 'vervang')).toBe(
      'for s in x:\n    antwoord = alex.delete(f"/b/{s}?naam=Sara")\n    print(antwoord)\n',
    );
    const app = 'def a():\n    return 1\n\n\ndef b():\n    return 2\n';
    expect(zetStukIn(app, 'def a():\n    return 3\n', 'vervang')).toBe(
      'def a():\n    return 3\n\n\ndef b():\n    return 2\n',
    );
    // Past het nergens, dan null, zoals draai.py dan stopt.
    expect(zetStukIn(script, 'iets(1)\n', 'vervang')).toBeNull();
    // Een functie loopt tot de volgende regel op het hoogste niveau: de lus
    // onder een hulpfunctie ging eerst mee weg. En async def is ook een functie.
    const metLus = 'def hulp():\n    return 1\n\n\nfor i in range(3):\n    print(hulp())\n';
    expect(zetStukIn(metLus, 'def hulp():\n    return 2\n', 'vervang')).toBe(
      'def hulp():\n    return 2\n\n\nfor i in range(3):\n    print(hulp())\n',
    );
    const asyncApp = '@app.get("/")\nasync def home():\n    return 1\n\n\nprint(2)\n';
    expect(zetStukIn(asyncApp, 'async def home():\n    return 3\n', 'vervang')).toBe(
      '@app.get("/")\nasync def home():\n    return 3\n\n\nprint(2)\n',
    );
    expect(zetStukIn(asyncApp, '@app.get("/")\nasync def home():\n    return 3\n', 'vervang')).toBe(
      '@app.get("/")\nasync def home():\n    return 3\n\n\nprint(2)\n',
    );
  });

  it('vervang doet hetzelfde als vervang() in src/gelukt/draai.py', () => {
    // CI doet de groene blokken na met draai.py; de link moet dezelfde stand geven.
    const gevallen: [string, string][] = [
      [
        'def hulp():\n    return 1\n\n\nfor i in range(3):\n    print(hulp())\n',
        'def hulp():\n    return 2\n',
      ],
      [
        '@app.get("/")\nasync def home():\n    return 1\n\n\nprint(2)\n',
        '@app.get("/")\nasync def home():\n    return 3\n',
      ],
      ['x = 1\nfor s in y:\n    a = b.c(1)\n    print(a)\n', '    a = b.c(2)\n'],
      [
        '@app.get(\n    "/a",\n)\ndef a():\n    return 1\n\n@app.get("/b")\ndef b():\n    return 2\n',
        '@app.get(\n    "/a",\n)\ndef a():\n    return 9\n',
      ],
    ];
    const map = join(process.cwd(), 'sites/informatica/fullstack/src/gelukt');
    const py = spawnSync(
      'python3',
      [
        '-I',
        '-c',
        `import json, sys\nsys.path.insert(0, ${JSON.stringify(map)})\nfrom draai import vervang\nprint(json.dumps([vervang(o, b) for o, b in json.load(sys.stdin)]))`,
      ],
      {
        input: JSON.stringify(gevallen),
        encoding: 'utf8',
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
      },
    );
    expect(py.stderr).toBe('');
    expect(gevallen.map(([o, b]) => zetStukIn(o, b, 'vervang'))).toEqual(JSON.parse(py.stdout));
  });

  it('getoond kent het stuk en zijn soort', () => {
    const les = '{/* erbij: test.py */}\n\n```python\nprint(1)\n```\n';
    expect(getoond(les)).toMatchObject([{ pad: 'test.py', stuk: true, soort: 'erbij' }]);
  });
});

describe('het adres van de link', () => {
  it('wijst naar de Online Editor, met het project in het #-deel', () => {
    expect(editorAdres('{2-3} ide=#project=abc')).toBe('/ide/#project=abc');
    expect(editorAdres('{2-3}')).toBeNull();
    expect(editorAdres(undefined)).toBeNull();
  });

  it('opent elke keer in hetzelfde tabblad, niet in een nieuw', () => {
    // Met target="_blank" laadde elk tabblad Python en FastAPI opnieuw. Met
    // een vaste naam komt een tweede link in de editor die al open staat
    // (luisterNaarLinks in de editor opent dan het project).
    const bron = readFileSync(new URL('../theme/CodeBlock/index.tsx', import.meta.url), 'utf8');
    expect(bron).toContain('target={EDITOR_TAB}');
    expect(bron).not.toMatch(/_blank|noopener/);
  });
});
