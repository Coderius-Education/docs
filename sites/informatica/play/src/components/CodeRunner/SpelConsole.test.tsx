// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SpelConsole from './SpelConsole';
import { kortConsole } from './foutmelding';

const FOUT = [
  { text: 'Traceback (most recent call last):\n', isError: true },
  { text: '  File "<jouw_code>", line 1, in <module>\n', isError: true },
  { text: "NameError: name 'scor' is not defined\n", isError: true },
];

let inBeeld: ReturnType<typeof vi.fn>;
beforeEach(() => {
  inBeeld = vi.fn();
  Element.prototype.scrollIntoView = inBeeld as unknown as Element['scrollIntoView'];
});
afterEach(cleanup);

describe('de console komt in beeld bij een fout', () => {
  // Op een telefoon staat de console onder het spel, en dat vulde het scherm:
  // het spel stopte, en de melding stond eronder, buiten beeld. In Chromium
  // nagespeeld op 390 bij 800: na de fout staat de hele melding in beeld.
  it('bij een foutmelding, en bij elke regel die erbij komt', () => {
    const { rerender } = render(
      <SpelConsole inhoud={kortConsole(FOUT.slice(0, 1), 'print(scor)')} />,
    );
    expect(inBeeld).toHaveBeenCalledTimes(1);
    expect(inBeeld).toHaveBeenLastCalledWith({ block: 'nearest' });
    // De melding komt regel voor regel binnen en wordt hoger.
    rerender(<SpelConsole inhoud={kortConsole(FOUT, 'print(scor)')} />);
    expect(inBeeld).toHaveBeenCalledTimes(2);
  });

  it('niet bij gewone uitvoer: de pagina verspringt niet bij elke print', () => {
    render(<SpelConsole inhoud={kortConsole([{ text: 'hoi\n', isError: false }])} />);
    expect(inBeeld).not.toHaveBeenCalled();
  });
});

describe('de console van de losse speeltuin', () => {
  // De console stond onder het spel, en alleen zolang het spel liep. Een fout
  // bij het laden stopt het spel: de melding verdween dan samen met het
  // spel. Hij staat nu onder de editor, en altijd.
  it('staat onder de editor, ook als er geen spel loopt', () => {
    const bron = readFileSync(
      join(process.cwd(), 'sites/informatica/play/src/pages/speeltuin.tsx'),
      'utf8',
    );
    const editor = bron.slice(
      bron.indexOf('className={styles.editorPanel}'),
      bron.indexOf('className={styles.outputPanel}'),
    );
    expect(editor).toContain('<CodeEditor');
    expect(editor).toContain('<SpelConsole');
    expect(editor.indexOf('<SpelConsole')).toBeGreaterThan(editor.indexOf('<CodeEditor'));
    expect(editor).not.toContain('isRunning');
    const spel = bron.slice(bron.indexOf('className={styles.outputPanel}'));
    expect(spel).not.toContain('<SpelConsole');
  });
});
