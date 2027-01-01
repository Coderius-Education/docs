import { describe, expect, it } from 'vitest';
import { filterTraceback, foutInProject, foutVan, foutVoorMelding } from './PyodideProvider';

// filterTraceback maakt van een Pyodide-traceback de foutmelding die de
// leerling ziet: "Fout op regel N" plus de laatste foutregel. Pyodide zet zijn
// eigen frames (_pyodide/_base.py) vóór de code van de leerling; die
// regelnummers mogen nooit in de melding belanden. De tracebacks hieronder
// volgen de letterlijke vorm van Pyodide 0.29 (Python 3.13).

// Bouwt een traceback op uit losse regels, zoals Pyodide 'm afdrukt.
function traceback(...regels: string[]): string {
  return `${regels.join('\n')}\n`;
}

const PYODIDE_FRAMES = [
  'Traceback (most recent call last):',
  '  File "/lib/python313.zip/_pyodide/_base.py", line 597, in eval_code_async',
  '    await CodeRunner(',
  '    ...<4 lines>...',
  '    ).run_async(globals, locals)',
  '  File "/lib/python313.zip/_pyodide/_base.py", line 411, in run_async',
  '    coroutine = eval(self.code, globals, locals)',
  '                ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^',
];

describe('filterTraceback', () => {
  it('geeft regelnummer en foutregel, zonder de interne frames van Pyodide', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 2, in <module>',
      "NameError: name 'onbekende_variabele' is not defined",
    );
    expect(filterTraceback(raw)).toBe(
      "Fout op regel 2\nNameError: name 'onbekende_variabele' is not defined",
    );
  });

  it('wijst bij geneste aanroepen naar de diepste regel in de code van de leerling', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 5, in <module>',
      '    print(deel(1, 0))',
      '          ~~~~^^^^^^',
      '  File "<exec>", line 2, in deel',
      '    return a / b',
      '           ~~^~~',
      'ZeroDivisionError: division by zero',
    );
    expect(filterTraceback(raw)).toBe('Fout op regel 2\nZeroDivisionError: division by zero');
  });

  it('begrijpt de vorm van een SyntaxError (regel zonder "in", bronregel en caret)', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 1',
      '    print("hoi"',
      '         ^',
      "SyntaxError: '(' was never closed",
    );
    expect(filterTraceback(raw)).toBe("Fout op regel 1\nSyntaxError: '(' was never closed");
  });

  it('neemt bij gekoppelde excepties de laatste regel en de laatste fout', () => {
    const raw = traceback(
      'Traceback (most recent call last):',
      '  File "<exec>", line 3, in <module>',
      "KeyError: 'naam'",
      '',
      'During handling of the above exception, another exception occurred:',
      '',
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 5, in <module>',
      'ValueError: geen naam gevonden',
    );
    expect(filterTraceback(raw)).toBe('Fout op regel 5\nValueError: geen naam gevonden');
  });

  it('laat het regelnummer weg als de fout niet in de code van de leerling zat', () => {
    const raw = traceback(
      'Traceback (most recent call last):',
      '  File "/lib/python313.zip/asyncio/tasks.py", line 3, in run',
      'RuntimeError: kapot',
    );
    expect(filterTraceback(raw)).toBe('RuntimeError: kapot');
  });

  it('valt terug op de laatste niet-lege regel als die niet op ...Error lijkt', () => {
    const raw = traceback(
      'Traceback (most recent call last):',
      '  File "<exec>", line 1, in <module>',
      'KeyboardInterrupt',
      '',
    );
    expect(filterTraceback(raw)).toBe('Fout op regel 1\nKeyboardInterrupt');
  });

  it('geeft een lege invoer ongewijzigd terug', () => {
    expect(filterTraceback('')).toBe('');
  });
});

// Voor de melding boven het veld (FoutMelding): dezelfde regel en dezelfde
// fout als in de uitvoer, en de soort erbij voor de link naar de uitleg.
describe('foutVan', () => {
  it('geeft de fout, zijn soort en de regel in de code van de leerling', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 5, in <module>',
      '  File "<exec>", line 2, in deel',
      'ZeroDivisionError: division by zero',
    );
    expect(foutVan(raw)).toEqual({
      tekst: 'ZeroDivisionError: division by zero',
      soort: 'ZeroDivisionError',
      regel: 2,
    });
  });

  it('een fout zonder tekst erachter heeft ook een soort', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 3, in <module>',
      'RecursionError',
    );
    expect(foutVan(raw)).toEqual({ tekst: 'RecursionError', soort: 'RecursionError', regel: 3 });
  });

  it('zonder regel in de code van de leerling is de regel null', () => {
    expect(foutVan('PythonError: iets ging mis')).toEqual({
      tekst: 'PythonError: iets ging mis',
      soort: 'PythonError',
      regel: null,
    });
  });

  // Uit de review: de melding boven het veld noemde de fout die de leerling
  // net had afgevangen, met een link naar de uitleg daarvan.
  it('bij een fout tijdens het afhandelen van een andere telt de laatste', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 4, in <module>',
      "ValueError: invalid literal for int() with base 10: 'x'",
      '',
      'During handling of the above exception, another exception occurred:',
      '',
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 6, in <module>',
      'TeJong: geen getal',
    );
    expect(foutVan(raw)).toEqual({ tekst: 'TeJong: geen getal', soort: 'TeJong', regel: 6 });
    expect(filterTraceback(raw)).toBe('Fout op regel 6\nTeJong: geen getal');
  });

  it('een fout met een tekst van meer regels: de eerste regel is de fout', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 1, in <module>',
      'ValueError: eerste regel',
      'tweede',
    );
    expect(foutVan(raw)).toMatchObject({ tekst: 'ValueError: eerste regel', soort: 'ValueError' });
  });

  it('een lege melding is geen fout', () => {
    expect(foutVan('')).toBeNull();
    expect(foutVan('\n  \n')).toBeNull();
  });

  it('zegt hetzelfde als de tekst in de uitvoer', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 2, in <module>',
      "NameError: name 'x' is not defined",
    );
    const fout = foutVan(raw);
    expect(filterTraceback(raw)).toBe(`Fout op regel ${fout?.regel}\n${fout?.tekst}`);
  });
});

// De melding boven het veld linkt naar de uitleg van foutmeldingen. Kan
// Pyodide niet laden (een schoolnetwerk dat het bestand tegenhoudt), dan is
// dat geen fout in de code van de leerling: eerst stond er dan "Er ging iets
// mis: Kan … niet laden" met links naar de uitleg van een NameError.
describe('foutVoorMelding', () => {
  it('een fout van Python geeft de melding', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 2, in <module>',
      "NameError: name 'x' is not defined",
    );
    expect(foutVoorMelding(raw)).toEqual(foutVan(raw));
    expect(foutVoorMelding(raw)).toMatchObject({ soort: 'NameError', regel: 2 });
  });

  it('een fout die niet van Python komt, geeft geen melding', () => {
    const raw = 'Kan https://voorbeeld.test/pyodide/pyodide.js niet laden';
    expect(foutVan(raw)).not.toBeNull();
    expect(foutVoorMelding(raw)).toBeNull();
    expect(foutVoorMelding('TypeError: Failed to fetch')).toBeNull();
    expect(foutVoorMelding('')).toBeNull();
  });

  it('een programma dat zichzelf stopt, geeft geen melding', () => {
    const raw = traceback(...PYODIDE_FRAMES, '  File "<exec>", line 3, in <module>', 'SystemExit');
    expect(foutVoorMelding(raw)).toBeNull();
  });
});

// Een project met meer bestanden (de IDE): de fout kan in een bestand zitten
// dat het startbestand importeert. Zonder het bestand stond er "Fout op regel
// 1", de regel van de import, bij code waar niets mis mee is.
describe('foutInProject', () => {
  it('noemt het bestand van het project waar de fout zit', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 1, in <module>',
      '  File "/home/pyodide/rekenen.py", line 4, in <module>',
      '    print(antwoord)',
      "NameError: name 'antwoord' is not defined",
    );
    expect(foutInProject(raw)).toEqual({
      tekst: "NameError: name 'antwoord' is not defined",
      bestand: 'rekenen.py',
      regel: 4,
    });
  });

  it('een fout in het startbestand heeft geen bestand', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 2, in <module>',
      'ZeroDivisionError: division by zero',
    );
    expect(foutInProject(raw)).toEqual({
      tekst: 'ZeroDivisionError: division by zero',
      bestand: null,
      regel: 2,
    });
  });

  it('de laatste stap in de code van de leerling telt, niet die in een pakket', () => {
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 3, in <module>',
      '  File "/home/pyodide/hulp/data.py", line 7, in laad',
      '  File "/lib/python3.13/json/decoder.py", line 345, in decode',
      'json.decoder.JSONDecodeError: Expecting value: line 1 column 1 (char 0)',
    );
    expect(foutInProject(raw)).toMatchObject({
      bestand: 'hulp/data.py',
      regel: 7,
    });
  });

  it('een fout over meer regels houdt zijn regels', () => {
    // Boek(jaar="x") bovenaan main.py: welk veld niet klopt, staat onder de
    // eerste regel van de fout.
    const raw = traceback(
      ...PYODIDE_FRAMES,
      '  File "<exec>", line 9, in <module>',
      '  File "/lib/python3.13/site-packages/pydantic/main.py", line 250, in __init__',
      'pydantic_core._pydantic_core.ValidationError: 1 validation error for Boek',
      'jaar',
      "  Input should be a valid integer [type=int_parsing, input_value='x', input_type=str]",
    );
    const fout = foutInProject(raw);
    expect(fout?.regel).toBe(9);
    expect(fout?.tekst).toMatch(
      /1 validation error for Boek\njaar\n {2}Input should be a valid integer/,
    );
  });

  it('zonder fout is er niets te noemen', () => {
    expect(foutInProject('')).toBeNull();
  });
});
