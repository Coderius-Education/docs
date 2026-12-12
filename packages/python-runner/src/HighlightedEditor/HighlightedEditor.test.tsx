// @vitest-environment jsdom
import { zetSchaal } from '@coderius/shared/components/EditorHulp/lettergrootte';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { HighlightedEditor } from './index';

// De Python-editor van de python-cursus en algoritmes: een textarea boven
// een gekleurde laag. Hij kreeg wat CodeMirror en Monaco al hadden (zie
// bewerken.ts), en de regel van een fout licht op. jsdom kent
// document.execCommand niet; de editor valt dan terug op onChange, en zo
// komt de nieuwe code hier binnen.

afterEach(cleanup);

function Veld({ begin, fout }: { begin: string; fout?: { regel: number | null } | null }) {
  const [code, setCode] = useState(begin);
  return <HighlightedEditor code={code} onChange={setCode} disabled={false} fout={fout} />;
}

const veld = () => screen.getByRole('textbox') as HTMLTextAreaElement;
const zetCursor = (van: number, tot = van) => {
  veld().focus();
  veld().setSelectionRange(van, tot);
  fireEvent.select(veld());
};

describe('de toetsen van de Python-editor', () => {
  it('een haakje sluit vanzelf', () => {
    render(<Veld begin="print" />);
    zetCursor(5);
    fireEvent.keyDown(veld(), { key: '(' });
    expect(veld().value).toBe('print()');
  });

  it('Ctrl+/ zet commentaar aan, ook als / een Shift nodig heeft', () => {
    render(<Veld begin={'x = 1\ny = 2'} />);
    zetCursor(0);
    fireEvent.keyDown(veld(), { key: '/', ctrlKey: true });
    expect(veld().value).toBe('# x = 1\ny = 2');
    zetCursor(0);
    fireEvent.keyDown(veld(), { key: '7', code: 'Slash', ctrlKey: true, shiftKey: true });
    expect(veld().value).toBe('x = 1\ny = 2');
  });

  it('Alt+pijl omlaag verplaatst de regel', () => {
    render(<Veld begin={'a\nb'} />);
    zetCursor(0);
    fireEvent.keyDown(veld(), { key: 'ArrowDown', altKey: true });
    expect(veld().value).toBe('b\na');
  });

  it('een gewone letter laat hij aan de browser', () => {
    render(<Veld begin="x" />);
    zetCursor(1);
    const ev = fireEvent.keyDown(veld(), { key: 'y' });
    expect(ev).toBe(true);
    expect(veld().value).toBe('x');
  });
});

describe('wat de editor laat oplichten', () => {
  it('de regel van een fout, tot de code verandert', () => {
    const fout = { regel: 2 };
    const { container } = render(<Veld begin={'x = 1\nprint(y)'} fout={fout} />);
    const rood = () => container.querySelectorAll('[data-fout-regel]');
    expect(rood()).toHaveLength(1);
    expect(rood()[0].textContent).toBe('print(y)');
    fireEvent.change(veld(), { target: { value: 'x = 1\nprint(x)' } });
    expect(rood()).toHaveLength(0);
  });

  it('het haakje naast de cursor en zijn paar, alleen met de focus', () => {
    const { container } = render(<Veld begin="print(1)" />);
    const paar = () =>
      Array.from(container.querySelectorAll('[data-haakje-paar]')).map((e) => e.textContent);
    expect(paar()).toEqual([]);
    zetCursor(6);
    expect(paar()).toEqual(['(', ')']);
    expect(container.querySelectorAll('[data-cursor-regel]')).toHaveLength(1);
    fireEvent.blur(veld());
    expect(paar()).toEqual([]);
  });
});

describe('uit de editor, en de lettergrootte', () => {
  it('Tab springt in, maar na Esc gaat Tab uit de editor', () => {
    render(<Veld begin="x" />);
    zetCursor(0);
    // fireEvent geeft false als de editor de toets overnam (preventDefault).
    expect(fireEvent.keyDown(veld(), { key: 'Tab' })).toBe(false);
    expect(fireEvent.keyDown(veld(), { key: 'Escape' })).toBe(true);
    expect(fireEvent.keyDown(veld(), { key: 'Tab' })).toBe(true);
    // Eén keer: daarna springt Tab weer in.
    expect(fireEvent.keyDown(veld(), { key: 'Tab' })).toBe(false);
    // Shift ertussen (voor Shift+Tab) telt niet als een andere toets.
    fireEvent.keyDown(veld(), { key: 'Escape' });
    fireEvent.keyDown(veld(), { key: 'Shift' });
    expect(fireEvent.keyDown(veld(), { key: 'Tab', shiftKey: true })).toBe(true);
    // Een andere toets na Esc: Tab springt weer in.
    fireEvent.keyDown(veld(), { key: 'Escape' });
    fireEvent.keyDown(veld(), { key: 'ArrowLeft' });
    expect(fireEvent.keyDown(veld(), { key: 'Tab' })).toBe(false);
  });

  it('de keuze van A− en A+ staat als --editor-schaal op de editor', () => {
    const { container } = render(<Veld begin="x" />);
    const vak = container.firstElementChild as HTMLElement;
    expect(vak.style.getPropertyValue('--editor-schaal')).toBe('1');
    act(() => zetSchaal(1.4));
    expect(vak.style.getPropertyValue('--editor-schaal')).toBe('1.4');
    act(() => zetSchaal(1));
  });
});
