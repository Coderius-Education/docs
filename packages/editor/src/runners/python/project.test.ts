import { describe, expect, it } from 'vitest';
import { PROJECTMAP, schrijfProject } from './project';

// Het bestandssysteem van Pyodide, nagemaakt: genoeg om te zien wat er na een
// run staat.
function nepPyodide() {
  const bestanden = new Map<string, string | Uint8Array>();
  const mappen = new Set<string>();
  const inMap = (map: string) =>
    [...bestanden.keys(), ...mappen].some((pad) => pad.startsWith(`${map}/`));
  return {
    bestanden,
    mappen,
    FS: {
      mkdir(pad: string) {
        if (mappen.has(pad)) throw new Error('bestaat al');
        mappen.add(pad);
      },
      writeFile(pad: string, inhoud: string | Uint8Array) {
        bestanden.set(pad, inhoud);
      },
      unlink(pad: string) {
        if (!bestanden.delete(pad)) throw new Error('geen bestand');
      },
      rmdir(pad: string) {
        if (inMap(pad)) throw new Error('niet leeg');
        mappen.delete(pad);
      },
    },
  };
}

const namen = (p: ReturnType<typeof nepPyodide>) =>
  [...p.bestanden.keys()].map((pad) => pad.slice(PROJECTMAP.length + 1)).sort();

describe('schrijfProject', () => {
  it('schrijft elk bestand behalve het startbestand, met zijn mappen', () => {
    const p = nepPyodide();
    schrijfProject(p, { 'main.py': 'x', 'hulp.py': 'y', 'templates/index.html': 'z' }, 'main.py');
    expect(namen(p)).toEqual(['hulp.py', 'templates/index.html']);
    expect(p.mappen.has(`${PROJECTMAP}/templates`)).toBe(true);
  });

  it('een bestand dat de leerling verwijderde of hernoemde, is bij de volgende run weg', () => {
    // `import oud` werkte nog na het verwijderen van oud.py, en een template
    // die weg was, bestond nog: de les over de verkeerde map liet zo niets zien.
    const p = nepPyodide();
    schrijfProject(p, { 'main.py': '', 'oud.py': '', 'templates/index.html': '' }, 'main.py');
    schrijfProject(p, { 'main.py': '', 'nieuw.py': '', 'index.html': '' }, 'main.py');
    expect(namen(p)).toEqual(['index.html', 'nieuw.py']);
    expect(p.mappen.has(`${PROJECTMAP}/templates`)).toBe(false);
  });

  it('wat het programma zelf schreef, blijft staan', () => {
    const p = nepPyodide();
    schrijfProject(p, { 'main.py': '', 'data/start.txt': '' }, 'main.py');
    // Het programma schreef een database naast het bestand van het project.
    p.bestanden.set(`${PROJECTMAP}/data/berichten.sqlite`, 'db');
    schrijfProject(p, { 'main.py': '' }, 'main.py');
    expect(namen(p)).toEqual(['data/berichten.sqlite']);
    expect(p.mappen.has(`${PROJECTMAP}/data`)).toBe(true);
  });

  it('een lege map van het project bestaat ook voor het programma', () => {
    const p = nepPyodide();
    schrijfProject(p, { 'main.py': '' }, 'main.py', ['static', 'templates/delen']);
    expect(p.mappen.has(`${PROJECTMAP}/static`)).toBe(true);
    expect(p.mappen.has(`${PROJECTMAP}/templates/delen`)).toBe(true);
  });

  it('een ander project ruimt de bestanden van het vorige op', () => {
    const p = nepPyodide();
    schrijfProject(p, { 'main.py': '', 'a.py': '' }, 'main.py');
    schrijfProject(p, { 'main.py': '', 'b.py': '' }, 'main.py');
    expect(namen(p)).toEqual(['b.py']);
  });

  it('een bestand en een map met dezelfde naam: een melding die zegt wat er mis is', () => {
    // Pyodide gooit dan een fout zonder tekst, en in de uitvoer stond
    // "[object Object]".
    const zet =
      (files: string[], mappen: string[] = []) =>
      () =>
        schrijfProject(
          nepPyodide(),
          Object.fromEntries(files.map((f) => [f, ''])),
          'main.py',
          mappen,
        );
    expect(zet(['main.py', 'templates', 'templates/index.html'])).toThrow(/allebei "templates"/);
    expect(zet(['main.py', 'static'], ['static'])).toThrow(/allebei "static"/);
    expect(zet(['main.py', 'a'], ['a/b'])).toThrow(/allebei "a"/);
    expect(zet(['main.py', 'templates/index.html'], ['templates'])).not.toThrow();
  });
});
