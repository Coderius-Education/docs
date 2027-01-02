// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startSpeler } from './index';
import { VAN_EDITOR, VAN_SPELER } from './protocol';

// De spelerpagina tussen de editor en de zandbak in. De test is allebei: hij
// stuurt als editor en antwoordt als zandbak. De regels voor een run staan in
// protocol.test.ts; of een spel echt draait, ziet alleen een browser.

type Bericht = Record<string, unknown>;
const editor = { postMessage: vi.fn() };
let vak: HTMLDivElement;
let opruimen: () => void;

const zandbak = () => vak.querySelector('iframe') as HTMLIFrameElement;
const stuur = (data: Bericht, source: unknown, origin = window.location.origin) =>
  window.dispatchEvent(new MessageEvent('message', { data, source: source as Window, origin }));
const vanEditor = (bericht: Bericht, origin?: string) =>
  stuur({ bron: VAN_EDITOR, ...bericht }, editor, origin);
const vanZandbak = (bericht: Bericht) => stuur(bericht, zandbak().contentWindow);
/** Wat de editor kreeg, zonder de bron. */
const naarEditor = () =>
  editor.postMessage.mock.calls.map(([d, doel]) => {
    expect(doel).toBe(window.location.origin);
    const { bron, ...rest } = d as Bericht;
    expect(bron).toBe(VAN_SPELER);
    return rest;
  });
/** Zet een luisteraar op de zandbak die er nu staat. */
const kijkMee = () =>
  vi.spyOn(zandbak().contentWindow as Window, 'postMessage').mockImplementation(() => {});
const geladen = async () => {
  zandbak().dispatchEvent(new Event('load'));
  await new Promise((r) => setTimeout(r, 0));
};
const SPEL = 'import play\nplay.new_circle()\nplay.start_program()';
const LUS = 'import pygame\nwhile True:\n    pass';
const run = (id: string, code = SPEL) =>
  vanEditor({ type: 'run', id, entry: 'main.py', bestanden: { 'main.py': code } });

beforeEach(() => {
  editor.postMessage.mockClear();
  vi.spyOn(window, 'parent', 'get').mockReturnValue(editor as unknown as Window);
  vak = document.body.appendChild(document.createElement('div'));
  opruimen = startSpeler(vak);
});
afterEach(() => {
  opruimen();
  vak.remove();
  vi.restoreAllMocks();
});

describe('de spelerpagina', () => {
  it('antwoordt de editor, en niemand anders', () => {
    vanEditor({ type: 'hallo' }, 'https://evil.test');
    stuur({ bron: VAN_EDITOR, type: 'hallo' }, window);
    stuur({ bron: 'iets', type: 'hallo' }, editor);
    expect(editor.postMessage).not.toHaveBeenCalled();
    vanEditor({ type: 'hallo' });
    expect(naarEditor()).toEqual([{ type: 'hallo' }]);
  });

  it('draait in een zandbak die niet bij de opslag van de cursussen kan', () => {
    expect(zandbak().getAttribute('sandbox')).toBe('allow-scripts allow-downloads');
  });

  it('geeft de run door als de zandbak geladen is, en de uitvoer terug', async () => {
    const post = kijkMee();
    run('1');
    expect(post).not.toHaveBeenCalled();
    await geladen();
    expect(post.mock.calls[0][0]).toMatchObject({
      type: 'run',
      requestId: '1',
      code: SPEL,
      mode: 'play',
    });
    vanZandbak({ type: 'stdout', requestId: '1', text: 'hoi\n' });
    vanZandbak({ type: 'error', requestId: '1', message: 'File "<jouw_code>", line 2' });
    // Van een eerdere run: de leerling is al verder.
    vanZandbak({ type: 'stdout', requestId: '0', text: 'oud' });
    expect(naarEditor()).toEqual([
      { type: 'uitvoer', id: '1', tekst: 'hoi\n' },
      { type: 'fout', id: '1', tekst: 'File "main.py", line 2\n', einde: true },
    ]);
  });

  it('een fout van een pygame-programma heet naar het bestand, zonder de omhulling', async () => {
    kijkMee();
    run('1', LUS);
    await geladen();
    const text =
      'Traceback (most recent call last):\n  File "<jouw_code>", line 9, in <module>\n  File "<jouw_code>", line 2, in main\nNameError: x\n';
    vanZandbak({ type: 'stderr', requestId: '1', text });
    const tekst = String(naarEditor().at(-1)?.tekst);
    expect(tekst).toContain('File "main.py", line 2, in <module>');
    expect(tekst).not.toContain('in main');
  });

  it('een project dat niet kan, geeft de reden en start niets', async () => {
    const post = kijkMee();
    vanEditor({ type: 'run', id: '1', entry: 'weg.py', bestanden: {} });
    await geladen();
    expect(post).not.toHaveBeenCalled();
    expect(naarEditor()).toEqual([
      { type: 'fout', id: '1', tekst: 'Het startbestand staat niet in je project.\n', einde: true },
    ]);
  });

  it('stopt een spel dat klaar is met een bericht, en een lus met een nieuwe zandbak', async () => {
    const post = kijkMee();
    const eerste = zandbak();
    run('1');
    await geladen();
    vanZandbak({ type: 'run-done', requestId: '1' });
    vanEditor({ type: 'stop', id: '1' });
    expect(post.mock.lastCall?.[0]).toEqual({ type: 'stop', requestId: '1' });
    expect(zandbak()).toBe(eerste);

    run('2', LUS);
    await geladen();
    vanEditor({ type: 'stop', id: '2' });
    // Een eigen lus keert nooit terug: alleen een nieuwe zandbak is echt stil.
    expect(zandbak()).not.toBe(eerste);
    expect(vak.querySelectorAll('iframe')).toHaveLength(1);
    expect(naarEditor()).toEqual([
      { type: 'gestopt', id: '1' },
      { type: 'gestopt', id: '2' },
    ]);
  });

  it('opnieuw starten tijdens het laden draait alleen de laatste', async () => {
    run('1');
    run('2');
    const post = kijkMee();
    await geladen();
    expect(post.mock.calls.map(([d]) => (d as Bericht).requestId)).toEqual(['2']);
  });
});
