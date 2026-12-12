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
