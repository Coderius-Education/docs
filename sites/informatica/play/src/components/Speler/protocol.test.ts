import { describe, expect, it } from 'vitest';
import { ensureAsync, rewriteTraceback } from '../CodeRunner/puur';
import {
  MAX_BESTANDEN,
  VAK_STIJL,
  bytesVanDataUrl,
  isGeldigPad,
  isVertrouwd,
  maakRun,
  netteMelding,
  oudeEditorLeeft,
} from './protocol';

describe('wie de speler mag aansturen', () => {
  it('een editor op dezelfde host', () => {
    expect(isVertrouwd('https://informatica.coderius.nl', 'https://informatica.coderius.nl')).toBe(
      true,
    );
  });

  it('niet een andere host, ook niet een ander vak of een subdomein', () => {
    expect(isVertrouwd('https://wiskunde.coderius.nl', 'https://informatica.coderius.nl')).toBe(
      false,
    );
    expect(isVertrouwd('https://evil.example', 'https://informatica.coderius.nl')).toBe(false);
    // Een zandbak-iframe heeft geen origin.
    expect(isVertrouwd('null', 'https://informatica.coderius.nl')).toBe(false);
  });

  // De IDE draait tot juli 2027 ook op ide.coderius.nl, en zet de speler dan
  // op informatica.coderius.nl in een iframe. Zonder deze regel kwam er geen
  // hallo, en stuurde de editor naar de verkeerde origin.
  // Een vaste datum waarop de IDE daar nog draait: met de echte datum werd
  // deze test na legacyLiveUntil vanzelf rood.
  const NOG_LIVE = new Date('2027-01-01T12:00:00Z');

  it('de IDE op zijn oude subdomein, naast de vak-host', () => {
    expect(
      isVertrouwd('https://ide.coderius.nl', 'https://informatica.coderius.nl', NOG_LIVE),
    ).toBe(true);
    expect(
      isVertrouwd('http://ide.localtest.me:8080', 'http://informatica.localtest.me:8080', NOG_LIVE),
    ).toBe(true);
  });

  it('niet het oude subdomein bij een ander domein, protocol, poort of vak', () => {
    expect(
      isVertrouwd('https://ide.evil.example', 'https://informatica.coderius.nl', NOG_LIVE),
    ).toBe(false);
    expect(
      isVertrouwd(
        'https://ide.coderius.nl.evil.example',
        'https://informatica.coderius.nl',
        NOG_LIVE,
      ),
    ).toBe(false);
    expect(isVertrouwd('http://ide.coderius.nl', 'https://informatica.coderius.nl', NOG_LIVE)).toBe(
      false,
    );
    expect(
      isVertrouwd('https://ide.coderius.nl:8443', 'https://informatica.coderius.nl', NOG_LIVE),
    ).toBe(false);
    expect(isVertrouwd('https://ide.coderius.nl', 'https://wiskunde.coderius.nl', NOG_LIVE)).toBe(
      false,
    );
    expect(
      isVertrouwd('https://python.coderius.nl', 'https://informatica.coderius.nl', NOG_LIVE),
    ).toBe(false);
  });

  // Na legacyLiveUntil draait de IDE niet meer op ide.coderius.nl: dan
  // vertrouwt de speler dat adres ook niet meer.
  it('het oude subdomein alleen zolang de IDE er draait', () => {
    const ide = 'https://ide.coderius.nl';
    const vak = 'https://informatica.coderius.nl';
    // Tot en met 31 juli in Nederland: om 23:30 nog wel, om 00:30 niet meer.
    expect(isVertrouwd(ide, vak, new Date('2027-07-31T21:30:00Z'))).toBe(true);
    expect(isVertrouwd(ide, vak, new Date('2027-07-31T22:30:00Z'))).toBe(false);
    expect(oudeEditorLeeft(new Date('2027-07-31T22:30:00Z'))).toBe(false);
    // Dezelfde host blijft altijd vertrouwd.
    expect(isVertrouwd(vak, vak, new Date('2030-01-01T00:00:00Z'))).toBe(true);
  });

  it('bij pnpm start twee poorten van localhost', () => {
    expect(isVertrouwd('http://localhost:3001', 'http://localhost:3000')).toBe(true);
    expect(isVertrouwd('http://localhost:3001', 'https://informatica.coderius.nl')).toBe(false);
  });
});

describe('paden in een project', () => {
  it('relatief, met mappen', () => {
    expect(isGeldigPad('main.py')).toBe(true);
    expect(isGeldigPad('plaatjes/vogel.png')).toBe(true);
  });

  it('niet buiten de projectmap', () => {
    for (const pad of ['', '/etc/passwd', '../main.py', 'a/../../b', 'a//b', './a', 'a\\b']) {
      expect(isGeldigPad(pad), pad).toBe(false);
    }
  });
});

describe('een run maken', () => {
  it('een programma met play krijgt start_program als het die vergeet', () => {
    const run = maakRun({ 'main.py': 'import play\nplay.new_box()\n' }, 'main.py', ensureAsync);
    expect(run).toMatchObject({ mode: 'play', lineOffset: 0 });
    expect('code' in run && run.code.trim().endsWith('play.start_program()')).toBe(true);
    const al = maakRun(
      { 'main.py': 'import play\nplay.start_program()\n' },
      'main.py',
      ensureAsync,
    );
    expect('code' in al && al.code).toBe('import play\nplay.start_program()\n');
  });

  it('een programma met alleen pygame krijgt een await in zijn lus', () => {
    const run = maakRun(
      { 'main.py': 'import pygame\nwhile True:\n    pass\n' },
      'main.py',
      ensureAsync,
    );
    expect(run).toMatchObject({ mode: 'pygame' });
    expect('code' in run && run.code).toContain('await asyncio.sleep(0)');
  });

  it('een plaatje gaat als bytes mee, tekst als tekst', () => {
    const run = maakRun(
      { 'main.py': 'import play\n', 'vogel.png': 'data:image/png;base64,iVBO' },
      'main.py',
      ensureAsync,
    );
    if (!('bestanden' in run)) throw new Error(run.fout);
    expect(run.bestanden['main.py']).toBe('import play\n');
    expect(run.bestanden['vogel.png']).toEqual(new Uint8Array([0x89, 0x50, 0x4e]));
  });

  it('weigert wat niet te draaien is, met een zin voor de leerling', () => {
    expect(maakRun(null, 'main.py', ensureAsync)).toHaveProperty('fout');
    expect(maakRun({ 'spel.py': '' }, 'main.py', ensureAsync)).toEqual({
      fout: 'Het startbestand staat niet in je project.',
    });
    expect(maakRun({ 'index.html': '' }, 'index.html', ensureAsync)).toHaveProperty('fout');
    expect(maakRun({ 'main.py': '', '../x.py': '' }, 'main.py', ensureAsync)).toEqual({
      fout: 'De bestandsnaam ../x.py kan niet.',
    });
    const veel = Object.fromEntries(
      Array.from({ length: MAX_BESTANDEN + 1 }, (_, i) => [`b${i}.py`, '']),
    );
    expect(maakRun({ ...veel, 'main.py': '' }, 'main.py', ensureAsync)).toHaveProperty('fout');
  });
});

describe('meldingen', () => {
  it('noemen het startbestand en de andere bestanden bij hun naam', () => {
    const tekst = [
      'Traceback (most recent call last):',
      '  File "<jouw_code>", line 3, in <module>',
      '  File "/home/pyodide/project/vogel.py", line 5, in vlieg',
      "NameError: name 'snelheid' is not defined",
    ].join('\n');
    const uit = netteMelding(tekst, 'main.py');
    expect(uit).toContain('File "main.py", line 3');
    expect(uit).toContain('File "vogel.py", line 5');
  });

  // Tic-Tac-Toe van CS50 in de IDE: runner.py (pygame) zet de speler in
  // `async def main()`. De melding noemde "runner.py, line 149, in <module>"
  // bij een bestand van 146 regels, en "in main" voor code op het hoofdniveau.
  // In Chromium gevangen; de getallen hier rekent ensureAsync zelf uit.
  it('van een omhuld pygame-programma: zonder de aanroep van de omhulling', () => {
    const code = [
      'import pygame',
      'import tictactoe as ttt',
      'while True:',
      '    klaar = ttt.terminal(bord)',
      'def main():',
      '    return 1',
    ].join('\n');
    const run = maakRun({ 'runner.py': code }, 'runner.py', ensureAsync);
    if ('fout' in run) throw new Error(run.fout);
    expect(run.mode).toBe('pygame');
    const omhuld = run.code.split('\n');
    const aanroep = omhuld.indexOf('await main()') + 1;
    const regel = omhuld.indexOf('        klaar = ttt.terminal(bord)') + 1;
    const ruw = [
      'Traceback (most recent call last):',
      `  File "<jouw_code>", line ${aanroep}, in <module>`,
      `  File "<jouw_code>", line ${regel}, in main`,
      '  File "/home/pyodide/project/tictactoe.py", line 53, in terminal',
      '    raise NotImplementedError',
      '  File "<jouw_code>", line 6, in main',
      'NotImplementedError',
    ].join('\n');
    const uit = netteMelding(
      rewriteTraceback(ruw, run.lineOffset, run.ingevoegd),
      'runner.py',
      true,
    ).split('\n');
    expect(uit).toEqual([
      'Traceback (most recent call last):',
      '  File "runner.py", line 4, in <module>',
      '  File "tictactoe.py", line 53, in terminal',
      '    raise NotImplementedError',
      // Een eigen functie main verderop blijft main.
      `  File "runner.py", line ${rewriteTraceback('File "<jouw_code>", line 6', run.lineOffset, run.ingevoegd).match(/\d+$/)?.[0]}, in main`,
      'NotImplementedError',
    ]);
    // Zonder omhulling (een programma met play) blijft alles staan.
    expect(netteMelding(ruw, 'runner.py')).toContain(`line ${aanroep}, in <module>`);
  });

  it('zonder de kleurcodes van de logger van play', () => {
    // In de uitvoer van de editor stond "(game_loop_wrapper.py:31)" met [0m erachter.
    const tekst =
      "\u001b[31mNameError: name 'snelheid' is not defined (game_loop_wrapper.py:31)\u001b[0m";
    expect(netteMelding(tekst, 'main.py')).toBe(
      "NameError: name 'snelheid' is not defined (game_loop_wrapper.py:31)",
    );
  });

  it('zonder de regels uit de binnenkant van Pyodide', () => {
    const tekst = [
      'Traceback (most recent call last):',
      '  File "/lib/python313.zip/_pyodide/_base.py", line 597, in eval_code_async',
      '    await CodeRunner(',
      '    ...<9 lines>...',
      '  File "<jouw_code>", line 2, in <module>',
      '  File "/home/pyodide/project/kapot.py", line 2, in <module>',
      '    print(y)',
      '          ^',
      "NameError: name 'y' is not defined",
    ].join('\n');
    expect(netteMelding(tekst, 'main.py').split('\n')).toEqual([
      'Traceback (most recent call last):',
      '  File "main.py", line 2, in <module>',
      '  File "kapot.py", line 2, in <module>',
      '    print(y)',
      '          ^',
      "NameError: name 'y' is not defined",
    ]);
  });

  it('een data:-URL zonder base64 is geen bestand', () => {
    expect(bytesVanDataUrl('data:text/plain,hallo')).toBeNull();
    expect(bytesVanDataUrl('print(1)')).toBeNull();
  });
});

describe('het vak van de speler', () => {
  // Kwam er op /play/speler een andere pagina van play binnen, dan lag haar
  // navbar over het spel en leek de editor een website te tonen.
  it('bedekt de hele pagina, boven alles wat er nog ligt', () => {
    expect(VAK_STIJL).toMatchObject({ position: 'fixed', inset: 0 });
    expect(VAK_STIJL.zIndex).toBe(2147483647);
  });
});
