import { describe, expect, it } from 'vitest';
import { GESTOPT, kortConsole, kortMelding, samenvatting } from './foutmelding';
import gevangen from './foutmelding.gevangen.json';
import { ensureAsync, rewriteTraceback } from './puur';

// De console van de speeltuin liet van een fout de hele traceback zien: tien
// regels voor een NameError op het hoofdniveau, eenentwintig voor een
// vergeten haakje, en drieëntwintig voor een fout in een functie met
// @play.repeat_forever, met de datum van de logger van play erboven en de
// kleurcodes van een terminal als losse tekens eromheen. De twee regels die
// ertoe doen stonden onderaan, in een vak van zes regels (in een les twee).
//
// `foutmelding.gevangen.json` zijn de meldingen zoals ze op de site
// binnenkwamen (play 3.5.0, Pyodide 0.29.4), gevangen in Chromium. Verandert
// play of Pyodide de vorm, vang ze dan opnieuw: een melding die de functie
// niet herkent, komt er gewoon heel uit, en dat valt hier op.

type Geval = { code: string; tekst: string };
const G = gevangen as Record<string, Geval>;
const kort = (naam: string) => kortMelding(G[naam].tekst, G[naam].code);

describe('een foutmelding in de console van de speeltuin', () => {
  it('een fout op het hoofdniveau: zonder de binnenkant van Pyodide, met de regel code', () => {
    expect(G.hoofdniveau.tekst.split('\n').length).toBe(10);
    expect(kort('hoofdniveau').tekst).toBe(
      [
        'Traceback (most recent call last):',
        '  File "<jouw_code>", line 4, in <module>',
        '    print(scor)',
        "NameError: name 'scor' is not defined",
        '',
      ].join('\n'),
    );
    expect(kort('hoofdniveau').gestopt).toBe(false);
  });

  it('een syntaxfout houdt de regel en het pijltje van Python zelf', () => {
    expect(kort('syntax').tekst).toBe(
      [
        'Traceback (most recent call last):',
        '  File "<jouw_code>", line 3',
        "    speler = play.new_box(color='orange'",
        '                         ^',
        "SyntaxError: '(' was never closed",
        '',
      ].join('\n'),
    );
  });

  it('een fout in een functie die play aanroept: alleen de regel van de leerling', () => {
    expect(G.lus.tekst.split('\n').length).toBe(23);
    const m = kort('lus');
    expect(m.tekst).toBe(
      [
        'Traceback (most recent call last):',
        '  File "<jouw_code>", line 7, in beweeg',
        '    speler.x += snelheid',
        "NameError: name 'snelheid' is not defined",
        GESTOPT,
        '',
      ].join('\n'),
    );
    expect(m.gestopt).toBe(true);
    expect(m.ingekort).toBe(true);
  });

  it('ook bij @play.when_program_starts, waar play het anders meldt', () => {
    expect(kort('start').tekst).toBe(
      [
        'Traceback (most recent call last):',
        '  File "<jouw_code>", line 7, in begin',
        '    speler.kleur()',
        "AttributeError: 'Box' object has no attribute 'kleur'",
        GESTOPT,
        '',
      ].join('\n'),
    );
  });

  it('een eigen functie die een eigen functie aanroept: beide stappen blijven', () => {
    expect(kort('genest').tekst).toBe(
      [
        'Traceback (most recent call last):',
        '  File "<jouw_code>", line 10, in beweeg',
        '    stap(5)',
        '  File "<jouw_code>", line 6, in stap',
        '    speler.x += hoeveel + extra',
        "NameError: name 'extra' is not defined",
        GESTOPT,
        '',
      ].join('\n'),
    );
  });

  it('geen kleurcodes, geen datum en geen bestand van play, in geen enkele melding', () => {
    for (const naam of Object.keys(G)) {
      const { tekst, heel } = kort(naam);
      // biome-ignore lint/suspicious/noControlCharactersInRegex: het teken ESC is precies wat er niet meer in mag staan
      expect(heel, naam).not.toMatch(/\u001b/);
      expect(tekst, naam).not.toMatch(
        /\d{4}-\d\d-\d\d|play - [A-Z]+ - |\.py:\d+\)|\/home\/pyodide|_pyodide/,
      );
    }
  });

  it('een waarschuwing van play is alleen haar tekst, en het spel loopt door', () => {
    const m = kort('waarschuwing');
    expect(m.tekst).toBe("begin\nFont 'bestaatniet' not found, using default font\n");
    expect(m.gestopt).toBe(false);
    // De vergeten await, zoals les 5.2 hem citeert: zonder datum ervoor en
    // zonder (async_helpers.py:74) erachter.
    expect(kort('await_').tekst).toBe(
      'Looks like you forgot "await" before timer() on line 7 of file <jouw_code>.\nTo fix this, write: await timer(...)\n',
    );
  });

  it('wat de leerling zelf print, blijft zoals het is', () => {
    // Ook als het op een logregel of een stap lijkt: alleen een bericht van
    // de logger van play verliest zijn staart.
    for (const tekst of [
      'klaar (level.py:3)\n',
      '  File "kaart.txt", line 2\n',
      'Score: 10\n',
      '    ingesprongen\n',
    ]) {
      expect(kortMelding(tekst).tekst).toBe(tekst);
      expect(kortMelding(tekst).ingekort).toBe(false);
    }
  });

  it('zonder de code erbij staat er geen regel code, en klopt de rest', () => {
    expect(kortMelding(G.lus.tekst).tekst).toBe(
      [
        'Traceback (most recent call last):',
        '  File "<jouw_code>", line 7, in beweeg',
        "NameError: name 'snelheid' is not defined",
        GESTOPT,
        '',
      ].join('\n'),
    );
  });

  it('een fout zonder één regel van de leerling houdt de fout zelf', () => {
    const tekst =
      'Traceback (most recent call last):\n  File "/home/pyodide/play/api/x.py", line 3, in f\n    g()\nValueError: kapot\n';
    expect(kortMelding(tekst).tekst).toBe(
      'Traceback (most recent call last):\nValueError: kapot\n',
    );
  });
});

describe('de regels van de console', () => {
  const alsRegels = (tekst: string, isError: boolean) =>
    tekst
      .split('\n')
      .slice(0, -1)
      .map((r) => ({ text: `${r}\n`, isError }));

  it('een melding die regel voor regel binnenkomt, is één melding', () => {
    const regels = [
      { text: 'begin\n', isError: false },
      ...alsRegels(G.lus.tekst, true),
      { text: 'na de fout\n', isError: false },
    ];
    const c = kortConsole(regels, G.lus.code);
    expect(c.regels.map((r) => r.isError)).toEqual([false, true, false]);
    expect(c.regels[1].text).toBe(kort('lus').tekst);
    expect(c.ingekort).toBe(true);
    expect(c.fout).toBe(true);
    // Wie alles wil zien, krijgt alles: elke regel, zonder de kleurcodes.
    expect(c.heel[1].text.split('\n').length).toBe(23);
    expect(c.heel[1].text).toContain('game_loop_wrapper.py');
  });

  it('alleen print: niets ingekort, geen fout', () => {
    const c = kortConsole([{ text: 'hoi\n', isError: false }]);
    expect(c).toMatchObject({ ingekort: false, fout: false });
    expect(c.regels).toEqual([{ text: 'hoi\n', isError: false }]);
  });

  it('een waarschuwing is geen fout: de console wordt er niet groter van', () => {
    const c = kortConsole(alsRegels(G.await_.tekst, true), G.await_.code);
    expect(c.fout).toBe(false);
    expect(c.ingekort).toBe(true);
  });

  it('een fout op het hoofdniveau is wel een fout', () => {
    const c = kortConsole([{ text: G.hoofdniveau.tekst, isError: true }], G.hoofdniveau.code);
    expect(c.fout).toBe(true);
  });
});

// Uit de review van de PR: twee meldingen waar de korte vorm niet klopte.
// Niet gevangen in de browser: opgebouwd in de vorm die Python ze geeft.
describe('wat de korte vorm eerst liet staan', () => {
  it('een functie die zichzelf blijft aanroepen: geen stappen door play', () => {
    const tekst = [
      'Traceback (most recent call last):',
      '  File "/lib/python313.zip/_pyodide/_base.py", line 597, in eval_code_async',
      '    await CodeRunner(',
      '  File "<jouw_code>", line 7, in <module>',
      '  File "<jouw_code>", line 5, in f',
      '  File "<jouw_code>", line 5, in f',
      '  [Previous line repeated 980 more times]',
      '  File "<jouw_code>", line 4, in f',
      '  File "/home/pyodide/play/api/generators.py", line 50, in new_box',
      '    return Box(',
      'RecursionError: maximum recursion depth exceeded',
      '',
    ].join('\n');
    const code = 'import play\n\ndef f():\n    play.new_box()\n    f()\n\nf()\n';
    const { tekst: kort } = kortMelding(tekst, code);
    expect(kort).toBe(
      [
        'Traceback (most recent call last):',
        '  File "<jouw_code>", line 7, in <module>',
        '    f()',
        '  File "<jouw_code>", line 5, in f',
        '    f()',
        '  File "<jouw_code>", line 5, in f',
        '    f()',
        '  [Previous line repeated 980 more times]',
        '  File "<jouw_code>", line 4, in f',
        '    play.new_box()',
        'RecursionError: maximum recursion depth exceeded',
        '',
      ].join('\n'),
    );
    expect(kort).not.toContain('generators.py');
    expect(samenvatting(kort)).toEqual({
      tekst: 'RecursionError: maximum recursion depth exceeded',
      soort: 'RecursionError',
      regel: 4,
    });
  });

  // Bij pygame-ce zet de speeltuin de code in een functie en roept die aan
  // (ensureAsync). Die aanroep staat voorbij het eind van de code van de
  // leerling: "line 6" in een programma van vier regels.
  it('pygame-ce: geen stap voor een regel die de leerling niet schreef', () => {
    const code = [
      'import pygame',
      'pygame.init()',
      'scherm = pygame.display.set_mode((400, 300))',
      'print(scor)',
    ].join('\n');
    const omhuld = ensureAsync(code);
    const aanroep = omhuld.code.split('\n').indexOf('await main()') + 1;
    const fout = omhuld.code.split('\n').indexOf('    print(scor)') + 1;
    const ruw = [
      'Traceback (most recent call last):',
      `  File "<jouw_code>", line ${aanroep}, in <module>`,
      `  File "<jouw_code>", line ${fout}, in main`,
      "NameError: name 'scor' is not defined",
      '',
    ].join('\n');
    const melding = rewriteTraceback(ruw, omhuld.lineOffset, omhuld.ingevoegd);
    // Zo komt hij binnen: de aanroep op een regel die er niet is.
    expect(melding).toContain('line 6, in <module>');
    expect(kortMelding(melding, code).tekst).toBe(
      [
        'Traceback (most recent call last):',
        '  File "<jouw_code>", line 4, in main',
        '    print(scor)',
        "NameError: name 'scor' is not defined",
        '',
      ].join('\n'),
    );
  });
});
