import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { foutInBestand } from './foutInBestand';

// De regel van een fout licht in de IDE op in het bestand waar hij zit, met
// een golflijn (MonacoPane), zoals in de andere editors.

const fout = { tekst: 'NameError: x', soort: 'NameError', regel: 7, bestand: 'tictactoe.py' };

describe('foutInBestand', () => {
  it('in het bestand van de fout', () => {
    expect(foutInBestand(fout, 'tictactoe.py')).toEqual({ regel: 7, tekst: 'NameError: x' });
  });
  it('niet in een ander bestand, en niet zonder regel', () => {
    expect(foutInBestand(fout, 'runner.py')).toBeNull();
    expect(foutInBestand({ ...fout, regel: null }, 'tictactoe.py')).toBeNull();
    expect(foutInBestand(null, 'tictactoe.py')).toBeNull();
  });
});

describe('de IDE geeft de fout aan de editor', () => {
  it('dezelfde fout als de melding boven de code', () => {
    const bron = readFileSync(new URL('./ProjectEditorImpl.tsx', import.meta.url), 'utf8');
    expect(bron).toContain('fout={foutInBestand(zichtbareFout, activePath)}');
    const pane = readFileSync(new URL('../../monaco/MonacoPane.tsx', import.meta.url), 'utf8');
    expect(pane).toContain('setModelMarkers(');
    expect(pane).toContain('isWholeLine: true');
  });
});

describe('letters en sneltoetsen in de Online Editor', () => {
  it('Monaco rekent met A− en A+, en de knop staat boven de code', () => {
    const pane = readFileSync(new URL('../../monaco/MonacoPane.tsx', import.meta.url), 'utf8');
    const editor = readFileSync(new URL('./ProjectEditorImpl.tsx', import.meta.url), 'utf8');
    expect(pane).toContain('fontSize: Math.round(14 * schaal)');
    expect(editor).toContain('<EditorHulp sneltoetsen={SNELTOETSEN_MONACO}');
  });
});
