import { routeUrl } from '@coderius/shared/sites';
import { describe, expect, it } from 'vitest';
import { TracebackLezer, foutUitTraceback, foutVanRun, meldingVan, plekVan } from './fout';
import { bordNamen, vanProject } from './micropython/MicroPythonRunner';
import { UITLEG_PLAY, UITLEG_PYTHON, UITLEG_WEB } from './uitleg';

// De melding boven de editor bij een fout, zoals in de oefenvelden van
// python, play en web: de regel, het bestand en de fout, met links naar de
// uitleg. Eerst stond een fout in de IDE alleen in de uitvoer.

const BESTANDEN = ['runner.py', 'tictactoe.py', 'map/hulp.py'];

describe('meldingVan', () => {
  it('neemt de soort uit de fout, en alleen de eerste regel', () => {
    expect(
      meldingVan(
        'ValidationError: 2 validation errors for Boek\ntitel\n  Field required',
        4,
        'main.py',
      ),
    ).toEqual({
      tekst: 'ValidationError: 2 validation errors for Boek',
      soort: 'ValidationError',
      regel: 4,
      bestand: 'main.py',
    });
  });

  it('een programma dat zichzelf stopt of Stop is geen fout', () => {
    expect(meldingVan('SystemExit: 0', 3, 'main.py')).toBeNull();
    expect(meldingVan('KeyboardInterrupt', 3, 'main.py')).toBeNull();
  });
});

describe('foutUitTraceback (play en MicroPython)', () => {
  // Zoals de speler van play hem stuurt (netteMelding): bestanden bij hun naam.
  const tictactoe = [
    'Traceback (most recent call last):',
    '  File "runner.py", line 92, in <module>',
    '  File "tictactoe.py", line 53, in terminal',
    '    raise NotImplementedError',
    'NotImplementedError',
  ].join('\n');

  it('de laatste stap in een bestand van het project, en de fout', () => {
    expect(foutUitTraceback(tictactoe, BESTANDEN)).toEqual({
      tekst: 'NotImplementedError',
      soort: 'NotImplementedError',
      regel: 53,
      bestand: 'tictactoe.py',
    });
  });

  it('een stap in play of de standaardbibliotheek telt niet', () => {
    const tekst = [
      'Traceback (most recent call last):',
      '  File "runner.py", line 7, in <module>',
      '  File "/lib/python3.13/site-packages/pygame/x.py", line 3, in f',
      "TypeError: 'int' object is not callable",
    ].join('\n');
    expect(foutUitTraceback(tekst, BESTANDEN)).toMatchObject({ bestand: 'runner.py', regel: 7 });
  });

  it('de laatste traceback telt, en kleurcodes van de logger van play gaan eraf', () => {
    const tekst = [
      '2026-12-12 play - CRITICAL - Error in game_loop:',
      'Traceback (most recent call last):',
      '  File "runner.py", line 3, in <module>',
      'ValueError: eerste',
      '',
      'During handling of the above exception, another exception occurred:',
      '',
      'Traceback (most recent call last):',
      '  File "map/hulp.py", line 9, in stap',
      "\u001b[31mNameError: name 'snelheid' is not defined\u001b[0m",
    ].join('\n');
    expect(foutUitTraceback(tekst, BESTANDEN)).toEqual({
      tekst: "NameError: name 'snelheid' is not defined",
      soort: 'NameError',
      regel: 9,
      bestand: 'map/hulp.py',
    });
  });

  it('zonder het bestand van play achter de fout van de logger', () => {
    // De logger van play zet " (game_loop_wrapper.py:31)" achter de fout:
    // een bestand van play, niet van de leerling.
    const tekst = [
      'Traceback (most recent call last):',
      '  File "main.py", line 7, in beweeg',
      "NameError: name 'snelheid' is not defined (game_loop_wrapper.py:31)",
    ].join('\n');
    expect(foutUitTraceback(tekst, ['main.py'])?.tekst).toBe(
      "NameError: name 'snelheid' is not defined",
    );
  });

  it('zonder traceback geen melding: een waarschuwing van play, de speler die niet laadt', () => {
    expect(foutUitTraceback('Het startbestand staat niet in je project.', BESTANDEN)).toBeNull();
  });

  it('MicroPython: het startbestand heet op het board main.py, de REPL <stdin>', () => {
    const naam = bordNamen({ files: { 'robot.py': '', 'lib/motor.py': '' }, entry: 'robot.py' });
    const board = [
      'Traceback (most recent call last):',
      '  File "main.py", line 5, in <module>',
      '  File "/lib/motor.py", line 2, in zet',
      "NameError: name 'pin' isn't defined",
    ].join('\n');
    expect(foutUitTraceback(board, ['robot.py', 'lib/motor.py'], naam)).toMatchObject({
      bestand: 'lib/motor.py',
      regel: 2,
    });
    const repl = [
      'Traceback (most recent call last):',
      '  File "<stdin>", line 1, in <module>',
      "NameError: name 'x' isn't defined",
    ].join('\n');
    expect(foutUitTraceback(repl, ['robot.py'], naam)).toMatchObject({
      bestand: null,
      regel: null,
    });
  });
});

describe('TracebackLezer: uitvoer die in stukken binnenkomt', () => {
  it('geeft de fout pas als de regel van de fout af is, en elke traceback één keer', () => {
    const lezer = new TracebackLezer(() => BESTANDEN);
    expect(lezer.lees('score: 1\nTraceb')).toEqual([]);
    expect(lezer.lees('ack (most recent call last):\n  File "runner.py", line 4,')).toEqual([]);
    expect(lezer.lees(' in <module>\nZeroDivisionError: division')).toEqual([]);
    expect(lezer.lees(' by zero\n')).toEqual([
      {
        tekst: 'ZeroDivisionError: division by zero',
        soort: 'ZeroDivisionError',
        regel: 4,
        bestand: 'runner.py',
      },
    ]);
    expect(lezer.lees('nog meer uitvoer\n')).toEqual([]);
  });

  it('twee fouten in één stuk: allebei, de laatste achteraan', () => {
    const lezer = new TracebackLezer(() => BESTANDEN);
    const stuk = [
      'Traceback (most recent call last):',
      '  File "runner.py", line 3, in <module>',
      'ValueError: eerste',
      '',
      'During handling of the above exception, another exception occurred:',
      '',
      'Traceback (most recent call last):',
      '  File "runner.py", line 5, in <module>',
      'TypeError: tweede',
      '',
    ].join('\n');
    expect(lezer.lees(stuk).map((f) => f.tekst)).toEqual([
      'ValueError: eerste',
      'TypeError: tweede',
    ]);
  });

  it("een traceback achter uitvoer op dezelfde regel (print met end='')", () => {
    const lezer = new TracebackLezer(() => ['main.py']);
    const fouten = lezer.lees(
      'scoreTraceback (most recent call last):\r\n  File "main.py", line 5, in <module>\r\nNameError: x\r\n',
    );
    expect(fouten).toEqual([
      { tekst: 'NameError: x', soort: 'NameError', regel: 5, bestand: 'main.py' },
    ]);
  });

  it('een fout uit de REPL van het board geeft geen melding boven de code', () => {
    const lezer = new TracebackLezer(
      () => ['robot.py'],
      bordNamen({ files: { 'robot.py': '' }, entry: 'robot.py' }),
    );
    const repl = lezer.lees(
      'Traceback (most recent call last):\n  File "<stdin>", line 1, in <module>\nNameError: x\n',
    );
    expect(repl).toHaveLength(1);
    expect(vanProject(repl)).toEqual([]);
  });

  it('een board dat zonder regeleinde print, laat de buffer niet groeien', () => {
    const lezer = new TracebackLezer(() => ['main.py']);
    for (let i = 0; i < 2000; i++) lezer.lees('.'.repeat(500));
    expect((lezer as unknown as { buffer: string }).buffer.length).toBeLessThan(40);
    // Een kop die over twee stukken valt, vindt hij nog.
    expect(lezer.lees('....Traceback (most rec')).toEqual([]);
    expect(
      lezer.lees('ent call last):\n  File "main.py", line 2, in <module>\nNameError: x\n'),
    ).toHaveLength(1);
  });

  it('regeleinden van een seriële poort (\\r\\n) tellen als gewone', () => {
    const lezer = new TracebackLezer(() => ['main.py']);
    const fouten = lezer.lees(
      'Traceback (most recent call last):\r\n  File "main.py", line 2, in <module>\r\nOSError: [Errno 19]\r\n',
    );
    expect(fouten).toEqual([
      { tekst: 'OSError: [Errno 19]', soort: 'OSError', regel: 2, bestand: 'main.py' },
    ]);
  });
});

describe('foutVanRun (Python en FastAPI in Pyodide)', () => {
  it('een fout in het startbestand noemt het startbestand', () => {
    const ruw = [
      'Traceback (most recent call last):',
      '  File "/lib/python313.zip/_pyodide/_base.py", line 597, in eval_code_async',
      '  File "<exec>", line 3, in <module>',
      "NameError: name 'leeftijd' is not defined",
    ].join('\n');
    expect(foutVanRun(ruw, 'pagerank.py')).toEqual({
      tekst: "NameError: name 'leeftijd' is not defined",
      soort: 'NameError',
      regel: 3,
      bestand: 'pagerank.py',
    });
  });

  it('een fout in een bestand dat het startbestand importeert, noemt dat bestand', () => {
    const ruw = [
      'Traceback (most recent call last):',
      '  File "<exec>", line 1, in <module>',
      '  File "/home/pyodide/rekenen.py", line 4, in deel',
      'ZeroDivisionError: division by zero',
    ].join('\n');
    expect(foutVanRun(ruw, 'main.py')).toMatchObject({ bestand: 'rekenen.py', regel: 4 });
  });

  it('sys.exit() en een fout zonder traceback (Pyodide laadt niet) geven geen melding', () => {
    expect(
      foutVanRun(
        'Traceback (most recent call last):\n  File "<exec>", line 2\nSystemExit: 0',
        'main.py',
      ),
    ).toBeNull();
    expect(foutVanRun('Kan pyodide.asm.js niet laden', 'main.py')).toBeNull();
  });
});

describe('plekVan', () => {
  it('zonder regel noemt de melding geen bestand', () => {
    // Een fout in FastAPI zelf (een antwoord dat niet bij het model past):
    // "Fout in main.py" stuurde de leerling naar een bestand zonder die fout.
    expect(plekVan(null, null, 'main.py')).toBeNull();
    expect(plekVan(null, 'reken.py', 'main.py')).toBeNull();
    expect(plekVan(4, null, 'main.py')).toBe('main.py');
    expect(plekVan(4, 'reken.py', 'main.py')).toBe('reken.py');
  });
});

describe('waar de melding naar linkt', () => {
  // De IDE heeft geen eigen pagina: hij linkt naar die van de cursus die de
  // taal leert, met het adres uit de registry. Dat elk anker op die pagina
  // bestaat, eisen foutuitleg.test.ts van python en web en
  // FoutMelding.test.tsx van play.
  it('Python, FastAPI en MicroPython naar Hulp van python', () => {
    expect(UITLEG_PYTHON.soorten.NameError).toBe(`${routeUrl('python', '/hulp')}#nameerror`);
  });

  it('een spel naar de pagina van play, een website naar Hulp van web', () => {
    expect(UITLEG_PLAY.soorten.NameError).toBe(
      `${routeUrl('play', '/er_gaat_iets_mis')}#nameerror`,
    );
    expect(UITLEG_PLAY.anders.to).toBe(routeUrl('play', '/docs/veelgemaakte-fouten'));
    expect(UITLEG_WEB.soorten.TypeError).toBe(`${routeUrl('web', '/hulp')}#typeerror`);
  });
});
