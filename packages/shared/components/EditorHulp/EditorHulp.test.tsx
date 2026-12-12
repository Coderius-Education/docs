// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import EditorHulp, { SNELTOETSEN_MONACO, SNELTOETSEN_PYTHON, sneltoetsenCodeMirror } from './index';
import {
  LETTERGROOTTE_SLEUTEL,
  STAPPEN,
  leesSchaal,
  stap,
  useLettergrootte,
  zetSchaal,
} from './lettergrootte';
import { delen } from './sneltoetsen';

// De knop Aa van elke editor: A− en A+ voor alle editors tegelijk, onthouden
// in de browser, en de sneltoetsen van die editor.

beforeAll(() => {
  // jsdom kent showModal en close niet.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
beforeEach(() => {
  localStorage.clear();
  zetSchaal(1);
});
afterEach(cleanup);

describe('de lettergrootte', () => {
  it('gaat per stap, en niet voorbij de kleinste of de grootste', () => {
    expect(stap(1, 1)).toBe(1.1);
    expect(stap(1, -1)).toBe(0.9);
    expect(stap(STAPPEN[0], -1)).toBe(STAPPEN[0]);
    expect(stap(STAPPEN[STAPPEN.length - 1], 1)).toBe(STAPPEN[STAPPEN.length - 1]);
    // Een waarde die geen stap is, telt als 1.
    expect(stap(1.03, 1)).toBe(1.1);
  });

  it('wordt bewaard, en een vreemde waarde in de opslag is 1', () => {
    zetSchaal(1.25);
    expect(localStorage.getItem(LETTERGROOTTE_SLEUTEL)).toBe('1.25');
    expect(leesSchaal()).toBe(1.25);
    zetSchaal(1);
    expect(localStorage.getItem(LETTERGROOTTE_SLEUTEL)).toBeNull();
    localStorage.setItem(LETTERGROOTTE_SLEUTEL, '7');
    expect(leesSchaal()).toBe(1);
  });

  it('A+ in één editor geldt meteen in elke editor op de pagina', () => {
    function Maat({ naam }: { naam: string }) {
      const { schaal } = useLettergrootte();
      return <span data-testid={naam}>{schaal}</span>;
    }
    render(
      <>
        <EditorHulp sneltoetsen={SNELTOETSEN_PYTHON} />
        <Maat naam="a" />
        <Maat naam="b" />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Aa, letters en sneltoetsen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Grotere letters' }));
    fireEvent.click(screen.getByRole('button', { name: 'Grotere letters' }));
    expect(screen.getByTestId('a').textContent).toBe('1.25');
    expect(screen.getByTestId('b').textContent).toBe('1.25');
    expect(screen.getByRole('status').textContent).toBe('125%');
    expect(localStorage.getItem(LETTERGROOTTE_SLEUTEL)).toBe('1.25');
  });

  it('volgt een keuze uit een ander tabblad van de browser', () => {
    function Maat() {
      return <span data-testid="m">{useLettergrootte().schaal}</span>;
    }
    render(<Maat />);
    localStorage.setItem(LETTERGROOTTE_SLEUTEL, '1.4');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: LETTERGROOTTE_SLEUTEL }));
    });
    expect(screen.getByTestId('m').textContent).toBe('1.4');
  });

  it('A− kan niet onder de kleinste stap', () => {
    zetSchaal(STAPPEN[0]);
    render(<EditorHulp sneltoetsen={SNELTOETSEN_PYTHON} />);
    fireEvent.click(screen.getByRole('button', { name: 'Aa, letters en sneltoetsen' }));
    expect(screen.getByRole('button', { name: 'Kleinere letters' })).toHaveProperty(
      'disabled',
      true,
    );
  });
});

describe('het venster', () => {
  it('opent met de sneltoetsen van die editor, en sluit', () => {
    render(<EditorHulp sneltoetsen={SNELTOETSEN_PYTHON} />);
    const dialoog = document.querySelector('dialog') as HTMLDialogElement;
    expect(dialoog.open).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Aa, letters en sneltoetsen' }));
    expect(dialoog.open).toBe(true);
    const rijen = dialoog.querySelectorAll('tbody tr');
    expect(rijen).toHaveLength(SNELTOETSEN_PYTHON.length);
    expect(dialoog.textContent).toContain('Ctrl+/');
    expect(dialoog.textContent).toContain('Esc, dan Tab');
    fireEvent.click(screen.getByRole('button', { name: 'Sluiten' }));
    expect(dialoog.open).toBe(false);
  });

  it('zonder letters (robotica heeft zijn eigen A− en A+) alleen de sneltoetsen', () => {
    render(<EditorHulp sneltoetsen={SNELTOETSEN_MONACO} letters={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sneltoetsen' }));
    expect(screen.queryByRole('button', { name: 'Grotere letters' })).toBeNull();
  });

  it('de lijst van CodeMirror noemt Ctrl+Enter en Ctrl+S alleen als de editor ze heeft', () => {
    const wat = (l: { wat: string }[]) => l.map((s) => s.wat);
    expect(wat(sneltoetsenCodeMirror({}))).not.toContain('Je code uitvoeren');
    const lijst = sneltoetsenCodeMirror({ uitvoeren: 'Speel', bewaren: 'Bewaar' });
    expect(lijst[0]).toMatchObject({ toetsen: ['Mod+Enter'], wat: 'Speel' });
    expect(lijst[1]).toMatchObject({ toetsen: ['Mod+S'], wat: 'Bewaar' });
  });

  it('noemt de toetsen zoals ze op een Mac heten', () => {
    expect(delen('Mod+Shift+Z', false)).toEqual(['Ctrl', 'Shift', 'Z']);
    expect(delen('Mod+Shift+Z', true)).toEqual(['Cmd', 'Shift', 'Z']);
    expect(delen('Shift+Alt+↑', true)).toEqual(['Shift', 'Option', '↑']);
    expect(delen('Ctrl+Space', true)).toEqual(['Ctrl', 'Spatie']);
  });
});
