import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { regelInTab } from './foutregel';

// Bij een fout licht zijn regel op in de editor, in het tabblad van zijn
// bestand, tot de leerling dat bestand verandert.

const fout = { tekst: 'TypeError: x', soort: 'TypeError', regel: 3, bestand: 'script.js' };

describe('regelInTab', () => {
  it('in het tabblad van het bestand, zolang de code gelijk is', () => {
    expect(regelInTab(fout, 'javascript', 'a\nb\nc', 'a\nb\nc')).toBe(3);
  });
  it('niet in een ander tabblad', () => {
    expect(regelInTab(fout, 'html', 'a\nb\nc', 'a\nb\nc')).toBeUndefined();
  });
  it('niet meer na een wijziging, en niet zonder regel', () => {
    expect(regelInTab(fout, 'javascript', 'a\nb\nc!', 'a\nb\nc')).toBeUndefined();
    expect(regelInTab({ ...fout, regel: null }, 'javascript', 'x', 'x')).toBeUndefined();
    expect(regelInTab(null, 'javascript', 'x', 'x')).toBeUndefined();
  });
});

describe('de editor van het oefenveld', () => {
  const bron = readFileSync(new URL('./CodeEditor.tsx', import.meta.url), 'utf8');
  const pane = readFileSync(new URL('./EditorPane.tsx', import.meta.url), 'utf8');
  it('elk tabblad houdt zijn eigen editor, zodat Ongedaan maken blijft werken', () => {
    // Met een key op het tabblad begon de editor bij elke wissel opnieuw, en was de
    // geschiedenis van het vorige tabblad weg.
    expect(bron).not.toContain('key={activeTab}');
    expect(bron).toContain('hidden={tab !== activeTab}');
    // Een editor pas als zijn tabblad open is geweest, niet drie per veld bij het laden.
    expect(bron).toContain('geopend.has(tab)');
  });
  it('Ctrl+Enter is Run, alleen in een veld met een Run-knop', () => {
    expect(pane).toContain("key: 'Mod-Enter'");
    expect(bron).toContain('onRun={livePreview ? undefined : handleRun}');
  });
  it('A− en A+ (EditorHulp) gelden in de editor, en de knop staat in de balk', () => {
    expect(pane).toContain('useLettergrootte()');
    expect(pane).toMatch(/\[language, foutRegel, heeftRun, schaal\]/);
    expect(bron).toContain('<EditorHulp');
  });
});
