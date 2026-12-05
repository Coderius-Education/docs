import { describe, expect, it } from 'vitest';
import { algemeneConfig } from './algemeen';
import { analyze } from './matchConcepts';
import { grootte, maakOverzicht, samenvatting, telRegels } from './overzicht';
import type { ProjectFiles } from './types';

// Het projectoverzicht van de algemene nakijker: wat zit er in een project
// waar geen conceptenlijst bij hoort (de meesterproef).

const config = algemeneConfig({
  storageKey: 'coderius:test:overzicht',
  naam: 'Test',
  beeldenKop: 'Beelden van je project',
});

/** Bestanden zoals readFiles ze oplevert: tekst gelezen, de rest niet. */
function project(inhoud: Record<string, string | null>): ProjectFiles {
  return Object.fromEntries(
    Object.entries(inhoud).map(([path, content]) => {
      const kind = config.classify(path);
      const gelezen = config.textKinds.includes(kind) ? content : null;
      return [
        path,
        { path, kind, content: gelezen, sizeBytes: content?.length ?? 2048, tooLarge: false },
      ];
    }),
  );
}

describe('telRegels', () => {
  it('telt lege regels niet, en een regel met alleen commentaar als commentaar', () => {
    const code = ['# de teller', 'teller = 0', '', 'teller += 1  # een erbij', '   ', ''].join(
      '\n',
    );
    expect(telRegels(code, 'python')).toEqual({ regels: 2, commentaar: 1 });
  });

  it('telt een docstring en een blok commentaar regel voor regel', () => {
    const python = ['def f():', '    """Doet iets.', '', '    Echt waar."""', '    return 1'];
    expect(telRegels(python.join('\n'), 'python')).toEqual({ regels: 2, commentaar: 2 });
    const cpp = ['/* Het spel', ' * van Sam', ' */', 'int main() {', '  return 0; // klaar', '}'];
    expect(telRegels(cpp.join('\n'), 'js')).toEqual({ regels: 3, commentaar: 3 });
  });

  it('kent zonder taal geen commentaar: elke regel met tekst telt', () => {
    expect(telRegels('# Mijn project\n\nEen spel.\n')).toEqual({ regels: 2, commentaar: null });
  });
});

describe('maakOverzicht', () => {
  const files = project({
    'spel/main.cpp': '// Het spel\n#include "speler.h"\n\nint main() {\n  return 0;\n}\n',
    'spel/speler.h': 'class Speler {\n  int levens;\n};\n',
    'spel/Program.cs': 'using System;\n// start\nConsole.WriteLine("Hoi");\n',
    'README.md': '# Mijn spel\n\nZo start je het.\n',
    'modellen/robot.blend': null,
    'modellen/robot.blend1': null,
    'spel/bin/Debug/spel.exe': null,
    'spel/obj/main.obj': null,
  });
  const o = maakOverzicht(files, config);

  it('zet de talen bovenaan, de meeste regels eerst, en dan de rest', () => {
    expect(o.soorten.map((s) => [s.label, s.bestanden, s.regels, s.commentaar])).toEqual([
      ['C en C++', 2, 7, 1],
      ['C#', 1, 2, 1],
      ['Tekst', 1, 2, null],
      ['3D-modellen', 1, null, null],
    ]);
    expect(o.code).toEqual({ bestanden: 3, regels: 9, commentaar: 2 });
  });

  it('telt niet mee wat een programma zelf aanmaakte', () => {
    // De build van C# en C++, en de reservekopie van Blender. `.obj` is in
    // obj/ een objectbestand van de compiler, geen 3D-model.
    expect(o.nietEigen).toBe(3);
    expect(o.bestanden.filter((b) => b.nietEigen).map((b) => b.pad)).toEqual([
      'modellen/robot.blend1',
      'spel/bin/Debug/spel.exe',
      'spel/obj/main.obj',
    ]);
    expect(o.soorten.some((s) => s.id === 'gebouwd')).toBe(false);
  });

  it('telt de mappen met eigen bestanden, en noemt elk bestand op pad', () => {
    // De projectmap zelf, modellen en spel: niet bin/ en obj/.
    expect(o.mappen).toBe(3);
    const paden = o.bestanden.map((b) => b.pad);
    expect(paden).toEqual([...paden].sort((a, b) => a.localeCompare(b)));
    expect(paden).toHaveLength(8);
    expect(o.bestanden.find((b) => b.pad === 'modellen/robot.blend')).toMatchObject({
      soort: 'model',
      regels: null,
      commentaar: null,
    });
  });

  it('zegt het in een zin', () => {
    expect(samenvatting(o)).toBe(
      '5 bestanden in 3 mappen. 9 regels code in C en C++ en C#, en 2 regels commentaar.',
    );
  });

  it('een project zonder code is geen fout', () => {
    // Een project in Blender heeft geen code. Eerst zei de nakijker dan
    // "Geen leesbare codebestanden gevonden: controleer je upload".
    const blender = project({ 'robot.blend': null, 'screenshots/render.png': null });
    const rapport = analyze(blender, config);
    expect(rapport.warnings).toEqual([]);
    expect(rapport.overzicht && samenvatting(rapport.overzicht)).toBe(
      '2 bestanden in 2 mappen. Geen code in een taal die deze pagina kent.',
    );
  });

  it('een lockfile en een bibliotheek tellen niet als werk van de leerling', () => {
    const web = project({
      'index.html': '<h1>Hoi</h1>\n',
      'package-lock.json': '{\n"a": 1\n}\n',
      'jquery.min.js': 'var a=1;\n',
    });
    const rapport = analyze(web, config);
    expect(rapport.overzicht?.nietEigen).toBe(2);
    expect(rapport.overzicht?.soorten.map((s) => s.id)).toEqual(['html']);
  });

  it('analyze maakt alleen een overzicht als de config erom vraagt', () => {
    expect(analyze(files, config).overzicht).toBeDefined();
    expect(analyze(files, { ...config, overzicht: undefined }).overzicht).toBeUndefined();
  });
});

describe('grootte', () => {
  it('schrijft bytes leesbaar, met een komma', () => {
    expect([812, 3400, 1_200_000].map(grootte)).toEqual(['812 B', '3,4 kB', '1,2 MB']);
  });
});
