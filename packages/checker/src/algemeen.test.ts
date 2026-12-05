import { describe, expect, it } from 'vitest';
import { TALEN, algemeneConfig, soortVan } from './algemeen';
import { validateCheckerConfig } from './validateConfig';

const config = algemeneConfig({
  storageKey: 'coderius:meesterproef:docent',
  naam: 'Meesterproef',
  beeldenKop: 'Beelden van je project',
});

describe('de algemene nakijker', () => {
  it('heeft een geldige config zonder concepten', () => {
    expect(validateCheckerConfig(config)).toEqual([]);
    expect(config.concepts).toEqual([]);
    expect(config.overzicht?.code).toEqual(TALEN.map((t) => t.id));
  });

  it('herkent de talen van een project op avontuur', () => {
    expect(
      ['main.cpp', 'speler.h', 'Program.cs', 'robot.ino', 'spel.py', 'Main.java'].map(soortVan),
    ).toEqual(['c', 'c', 'cs', 'c', 'py', 'java']);
  });

  it('elke extensie hoort bij één taal', () => {
    const alle = TALEN.flatMap((t) => t.ext);
    expect(alle.length).toBe(new Set(alle).size);
  });

  it('kent een model van Blender, en houdt de reservekopie erbuiten', () => {
    expect(soortVan('robot.blend')).toBe('model');
    expect(soortVan('robot.blend1')).toBe('gebouwd');
    expect(soortVan('modellen/kubus.obj')).toBe('model');
  });

  it('wat een compiler aanmaakt, is van niemand', () => {
    // bin/ en obj/ van C#, Debug/ en x64/ van Visual Studio. Een .obj is daar
    // een objectbestand, geen 3D-model.
    expect(
      ['bin/Debug/net8.0/spel.dll', 'obj/main.obj', 'x64/Debug/main.obj', 'spel.exe'].map(soortVan),
    ).toEqual(['gebouwd', 'gebouwd', 'gebouwd', 'gebouwd']);
    // Alleen een map die precies zo heet: `binair/` is van de leerling.
    expect(soortVan('binair/zoek.py')).toBe('py');
    expect(soortVan('src/bin/hulp.py')).toBe('gebouwd');
  });

  it('elke video is een opname, en een map screenshots telt op elke diepte', () => {
    expect(soortVan('demo.mp4')).toBe('opname');
    expect(soortVan('docs/screenshots/menu.png')).toBe('schermafbeelding');
    expect(soortVan('Schermafbeelding 2026-12-01 101523.png')).toBe('schermafbeelding');
    expect(soortVan('textures/steen.png')).toBe('afbeelding');
  });

  it('wat hij niet kent, is overig, ook een bestand zonder extensie', () => {
    expect(['LICENSE', '.gitignore', 'iets.xyz'].map(soortVan)).toEqual([
      'overig',
      'overig',
      'overig',
    ]);
    expect(soortVan('CMakeLists.txt')).toBe('project');
  });

  it('noemt de PDF naar het werk en de dag', () => {
    expect(config.pdfFilename(new Date(2026, 11, 5))).toBe(
      'Beoordeling Meesterproef - 2026-12-05.pdf',
    );
  });

  it('een lockfile is geen werk van de leerling', () => {
    expect(config.bibliotheek?.('package-lock.json', '')).toBe(true);
    expect(config.bibliotheek?.('app/poetry.lock', '')).toBe(true);
    expect(config.bibliotheek?.('main.py', 'print(1)')).toBe(false);
  });
});
