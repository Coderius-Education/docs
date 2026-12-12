import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { foutRegelNu } from './foutregel';

// De regel van een fout licht op in de editor van play, zoals in de
// Python-editor, tot de leerling de code verandert.

describe('foutRegelNu', () => {
  const fout = { regel: 7, tekst: "NameError: name 'snelheid' is not defined" };
  it('de regel zolang de code die van de fout is', () => {
    expect(foutRegelNu(fout, 'a', 'a')).toBe(7);
  });
  it('niets na een wijziging, zonder regel of zonder fout', () => {
    expect(foutRegelNu(fout, 'ab', 'a')).toBeUndefined();
    expect(foutRegelNu({ regel: null }, 'a', 'a')).toBeUndefined();
    expect(foutRegelNu(null, 'a', null)).toBeUndefined();
  });
});

describe('de editor van play', () => {
  const bron = readFileSync(new URL('./CodeEditor.js', import.meta.url), 'utf8');
  it('heeft zoeken, aanvullen, Backspace in een leeg paar en Ctrl+Enter', () => {
    // Web en robotica hadden ze al (de basicSetup van @uiw); play bouwt zijn
    // editor zelf en miste ze.
    for (const deel of [
      '...searchKeymap',
      'highlightSelectionMatches()',
      'autocompletion()',
      '...completionKeymap',
      '...closeBracketsKeymap',
      "key: 'Mod-Enter'",
    ]) {
      expect(bron, deel).toContain(deel);
    }
  });
  it('de veldjes en de speeltuin geven de fout en Speel door', () => {
    const veld = readFileSync(new URL('../PygbagRunner/index.jsx', import.meta.url), 'utf8');
    const speeltuin = readFileSync(new URL('../../pages/speeltuin.tsx', import.meta.url), 'utf8');
    for (const b of [veld, speeltuin]) {
      expect(b).toContain('fout={consoleKort.laatste}');
      expect(b).toMatch(/onRun=\{/);
    }
  });
});

// Het venster Letters en sneltoetsen (EditorHulp) noemt de toetsen van een
// editor met CodeMirror. Elke toets daarin moet CodeMirror ook echt kennen,
// op Windows en op een Mac; wat de editors zelf toevoegen (Ctrl+Enter,
// Ctrl+S, Tab en Esc dan Tab) staat er niet in.
describe('de sneltoetsen in het venster van de editor', () => {
  type Binding = { key?: string; mac?: string; win?: string; linux?: string };
  const normaal = (combinatie: string, scheiding: RegExp) =>
    combinatie
      .split(scheiding)
      .map(
        (t) =>
          ({ '↑': 'arrowup', '↓': 'arrowdown', space: 'space' })[t.toLowerCase()] ??
          t.toLowerCase(),
      )
      .sort()
      .join('-');
  async function bekend(mac: boolean) {
    const cm = await import('./codemirror');
    const alles = [
      ...cm.defaultKeymap,
      ...cm.historyKeymap,
      ...cm.searchKeymap,
      ...cm.completionKeymap,
    ] as Binding[];
    return new Set(
      alles
        .map((b) => (mac ? (b.mac ?? b.key) : (b.win ?? b.key ?? b.linux)))
        .filter((k): k is string => !!k)
        .map((k) => normaal(k, /-(?!$)/)),
    );
  }
  it('elke toets bestaat in CodeMirror', async () => {
    const { sneltoetsenCodeMirror } = await import('@coderius/shared/components/EditorHulp');
    for (const mac of [false, true]) {
      const kent = await bekend(mac);
      for (const s of sneltoetsenCodeMirror({})) {
        for (const combinatie of mac && s.mac ? s.mac : s.toetsen) {
          if (['Tab', 'Shift+Tab', 'Esc'].includes(combinatie)) continue;
          expect(kent, `${combinatie} (${mac ? 'Mac' : 'Windows'})`).toContain(
            normaal(combinatie, /\+(?!$)/),
          );
        }
      }
    }
  });
  it('de editor neemt de lettergrootte over zonder opnieuw te bouwen', () => {
    const bron = readFileSync(new URL('./CodeEditor.js', import.meta.url), 'utf8');
    expect(bron).toContain('useLettergrootte()');
    expect(bron).toContain('letterVak.current.reconfigure');
  });
});
