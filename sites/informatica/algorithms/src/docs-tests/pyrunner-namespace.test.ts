import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type PyodideInterface, foutVan } from '@coderius/python-runner/PyodideProvider';
import { laadLokalePyodide } from '@coderius/python-runner/pyodide-in-node';
import { beforeAll, describe, expect, it } from 'vitest';
import { KLAARGEZET, VAN_DE_RUNNER, draaiInVerseMain } from '../components/PyRunner/draai';

const IMPL = readFileSync(
  fileURLToPath(new URL('../components/PyRunner/PyRunnerImpl.tsx', import.meta.url)),
  'utf8',
);

// Alle runners op een pagina delen één Pyodide. Draaide een runner zonder
// eigen globals, dan bleef alles van een eerdere run staan, ook van een andere
// runner op de pagina. Bij de leerling-doorloop van de route machine learning
// gaf een vergeten `score = 0` daardoor geen NameError maar de score van het
// onderzoek, werkte `random` zonder import, en vond de Bouw zelf van de buren
// een functie `doodlopend()` die alleen in de opdracht erboven stond. Deze
// test draait de echte Pyodide in node, zoals de python-runner dat doet.

let py: PyodideInterface;
let uitvoer = '';

beforeAll(async () => {
  py = await laadLokalePyodide();
  py.setStdout({
    batched: (s: string) => {
      uitvoer += `${s}\n`;
    },
  });
}, 120_000);

async function draai(code: string, verborgen?: string): Promise<string> {
  uitvoer = '';
  await draaiInVerseMain(py, code, verborgen);
  return uitvoer;
}

async function fout(code: string, verborgen?: string): Promise<string> {
  try {
    await draai(code, verborgen);
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  return '';
}

describe('elke run van PyRunner begint leeg', () => {
  it('een variabele van een vorige run bestaat niet meer', async () => {
    expect(await draai('score = 3\nprint(score)')).toBe('3\n');
    expect(await fout('print(score)')).toContain("NameError: name 'score' is not defined");
  });

  it('een import van een vorige run geldt niet meer', async () => {
    await draai('import random\nrandom.seed(1)');
    expect(await fout('print(random.random())')).toContain("name 'random' is not defined");
  });

  it('de verborgen code en de editor delen wel hun namen', async () => {
    const verborgen = 'def buren(v):\n    return [v]';
    expect(await draai('print(buren(1))', verborgen)).toBe('[1]\n');
    expect(await fout('print(buren(1))')).toContain("name 'buren' is not defined");
  });

  it('de code draait als __main__ en geeft de bomen terug', async () => {
    expect(await draai('if __name__ == "__main__":\n    print("hoofd")')).toBe('hoofd\n');
    uitvoer = '';
    const bomen = await draaiInVerseMain(py, "_coderius_bomen = [['S', ['zn', 'kat']]]");
    expect(JSON.parse(bomen)).toEqual([['S', ['zn', 'kat']]]);
    expect(JSON.parse(await draaiInVerseMain(py, 'x = 1'))).toEqual([]);
  });

  it('na een fout staat de echte __main__ terug', async () => {
    expect(await fout('1 / 0')).toContain('ZeroDivisionError');
    expect(py.runPython('import sys; sys.modules["__main__"] is _coderius_echte_main')).toBe(true);
  });
});

// De klaargezette code en de code van de editor draaiden onder dezelfde naam.
// Bij een fout in een klaargezette functie zei het veld dan "Fout op regel 2":
// regel 2 van code die de leerling niet ziet. De melding boven het veld noemt
// die regel ook, en linkt naar de uitleg van de fout.
describe('een fout wijst naar de regel in de editor', () => {
  const verborgen = [
    'def controleer(lijst):',
    '    assert lijst == sorted(lijst), "de lijst is niet gesorteerd"',
    '',
    'def derde(lijst):',
    '    return lijst[2]',
  ].join('\n');

  it('een test in de klaargezette code die faalt: de regel van de aanroep', async () => {
    const raw = await fout('getallen = [3, 1, 2]\n\n\ncontroleer(getallen)', verborgen);
    expect(raw).toContain(`File "${KLAARGEZET}", line 2, in controleer`);
    expect(foutVan(raw)).toEqual({
      tekst: 'AssertionError: de lijst is niet gesorteerd',
      soort: 'AssertionError',
      regel: 4,
    });
  });

  it('een fout in een klaargezette functie: de regel in de editor die hem aanriep', async () => {
    const raw = await fout('kort = [1]\nprint(derde(kort))', verborgen);
    expect(foutVan(raw)).toMatchObject({ soort: 'IndexError', regel: 2 });
  });

  it('een fout in de code van de editor zelf houdt zijn regel', async () => {
    const raw = await fout('x = 1\nprint(y)', verborgen);
    expect(foutVan(raw)).toMatchObject({ soort: 'NameError', regel: 2 });
  });
});

// Ook de code van de runner zelf draaide als `<exec>`: het ophalen van de
// bomen en van de grafieken. Viel die om (een grafiek die pas bij het tekenen
// faalt), dan noemde de melding een regel van dat stukje: "Fout op regel 17"
// bij een programma van zes regels.
describe('een fout in de code van de runner zelf noemt geen regel van de leerling', () => {
  it('bomen die niet als JSON te schrijven zijn', async () => {
    const raw = await fout('x = 1\ny = 2\n_coderius_bomen = [{1, 2}]');
    expect(raw).toContain(`File "${VAN_DE_RUNNER}", line 1`);
    expect(foutVan(raw)).toMatchObject({ soort: 'TypeError', regel: null });
  });

  it('elk stukje dat de runner zelf draait, heeft de naam van de runner', () => {
    const aanroepen = [...IMPL.matchAll(/py\.runPythonAsync\(([\s\S]*?)\);/g)].map((m) => m[1]);
    expect(aanroepen.length).toBeGreaterThanOrEqual(3);
    for (const aanroep of aanroepen) expect(aanroep).toContain('filename: VAN_DE_RUNNER');
  });
});

// Wat een programma printte voordat het omviel, was weg: de uitvoer werd
// alleen na een geslaagde run gezet. Een leerling die met print zocht waar
// het misging, zag alleen de fout.
describe('na een fout blijft de uitvoer van het programma staan', () => {
  it('de uitvoer tot de fout komt bij de leerling', async () => {
    uitvoer = '';
    await fout('print("ronde 1")\nprint("ronde 2")\nprint(1 / 0)');
    expect(uitvoer).toBe('ronde 1\nronde 2\n');
  });

  it('het veld zet die uitvoer ook na een fout', () => {
    const run = IMPL.slice(IMPL.indexOf('const handleRun'), IMPL.indexOf('const handleStap'));
    const vangt = run.slice(run.indexOf('} catch (e: unknown) {'));
    expect(vangt).toContain('setStdout(out)');
    expect(vangt).toContain('setFout(gestart ? foutVoorMelding(raw) : null)');
    // De uitvoer staat buiten de try, anders kan de catch er niet bij.
    expect(run.indexOf("let out = '';")).toBeLessThan(run.indexOf('try {'));
  });
});

// Laadt matplotlib niet (een schoolnetwerk dat de wheels tegenhoudt), dan
// valt het klaarzetten om met een ModuleNotFoundError: een fout van Python,
// maar niet in de code van de leerling. In Chromium nagespeeld met
// geblokkeerde wheels: er stond een melding met links naar de uitleg.
describe('een fout bij het klaarzetten is geen fout van de leerling', () => {
  it('de melding komt pas vanaf het draaien van de code van de leerling', () => {
    const run = IMPL.slice(IMPL.indexOf('const handleRun'), IMPL.indexOf('const handleStap'));
    const klaar = run.indexOf('await maakKlaar()');
    const gestart = run.indexOf('gestart = true;');
    const draait = run.indexOf('await draaiInVerseMain(');
    expect(klaar).toBeGreaterThan(0);
    expect(gestart).toBeGreaterThan(klaar);
    expect(draait).toBeGreaterThan(gestart);
    // Tussen het teken en het draaien staat niets dat nog kan omvallen.
    expect(run.slice(gestart, draait)).not.toContain('await');
  });
});
