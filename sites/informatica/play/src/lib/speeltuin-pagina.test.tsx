// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// De losse speeltuin (/play/speeltuin) als geheel, zoals een leerling hem
// gebruikt. Het spelvenster en CodeMirror zijn nagemaakt; die hebben elk hun
// eigen test (SharedRunner.test.ts, CodeEditor.test.tsx).

interface Run {
  ownerId: string;
  code: string;
  mode: string;
  listeners: {
    onStdout: (tekst: string) => void;
    onStderr: (tekst: string) => void;
    onError: (melding: string, fataal: boolean) => void;
    onPreempted: () => void;
  };
}
const runs: Run[] = [];
const gestopt: string[] = [];
vi.mock('../components/SharedRunner', () => ({
  schedule: () => {},
  requestRun: (run: Run) => runs.push(run),
  stop: (ownerId: string) => gestopt.push(ownerId),
}));
vi.mock('../components/CodeRunner/CodeEditor', () => ({
  default: (props: {
    value: string;
    onChange: (code: string) => void;
    onRun?: () => void;
  }) => (
    <textarea
      aria-label="code"
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.ctrlKey) props.onRun?.();
      }}
    />
  ),
}));
vi.mock('@docusaurus/BrowserOnly', () => ({
  default: ({ children }: { children: () => React.ReactNode }) => children(),
}));
vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

// De opslag zelf is echt; alleen de IndexedDB van de browser is hier een Map.
const kast = vi.hoisted(() => new Map<string, unknown>());
vi.mock('@coderius/shared/oefenveld/opslag', async (echt) => {
  const opslag = await echt<typeof import('@coderius/shared/oefenveld/opslag')>();
  const maakOpslag: typeof opslag.maakOpslag = (opties) =>
    opslag.maakOpslag({
      ...opties,
      lade: null,
      kast: {
        get: async (sleutel) => kast.get(sleutel),
        set: async (sleutel, waarde) => {
          kast.set(sleutel, waarde);
        },
        del: async (sleutel) => {
          kast.delete(sleutel);
        },
      },
    });
  return { ...opslag, maakOpslag };
});

const dialoog = vi.hoisted(() => ({ zeker: true, vragen: [] as string[] }));
vi.mock('@coderius/shared/dialoog', () => ({
  bevestig: async (tekst: string) => {
    dialoog.vragen.push(tekst);
    return dialoog.zeker;
  },
  meld: async () => {},
}));

const { default: Speeltuin } = await import('../pages/speeltuin');
const { DEFAULT_CODE_PLAY, neemOver, speeltuinOpslag } = await import('./speeltuin-opslag');
const { codeerDeelLink } = await import('./deellink');

// jsdom kent scrollIntoView niet; de keuzelijst gebruikt hem bij het openen.
Element.prototype.scrollIntoView = () => {};

const NAAM_FOUT =
  'Traceback (most recent call last):\n  File "<jouw_code>", line 2, in <module>\nNameError: name \'naam\' is not defined';

const knop = (naam: string | RegExp) =>
  screen.getByRole('button', { name: naam }) as HTMLButtonElement;
const editor = () => screen.getByLabelText('code') as HTMLTextAreaElement;
const typ = (code: string) => fireEvent.change(editor(), { target: { value: code } });
const speelMetToetsen = () => fireEvent.keyDown(editor(), { key: 'Enter', ctrlKey: true });

async function open() {
  render(<Speeltuin />);
  await screen.findByLabelText('code');
}

beforeEach(() => {
  runs.length = 0;
  gestopt.length = 0;
  dialoog.zeker = true;
  dialoog.vragen = [];
  kast.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/play/speeltuin');
});
afterEach(cleanup);

describe('een programma draaien', () => {
  it('draait de code uit de editor, en vult play.start_program() aan', async () => {
    await open();
    typ('import play\nplay.new_circle()');
    fireEvent.click(knop(/Uitvoeren/));
    expect(runs).toHaveLength(1);
    expect(runs[0].code).toBe('import play\nplay.new_circle()\nplay.start_program()');
    expect(runs[0].mode).toBe('play');
    knop(/Stop/);
  });

  it('Ctrl+Enter terwijl het spel draait, start de nieuwe code', async () => {
    // Eerst maakte dat alleen de console leeg: het oude spel draaide door, met
    // de oude code, en de nieuwe run bleef liggen.
    await open();
    fireEvent.click(knop(/Uitvoeren/));
    typ('import play\nprint("nieuw")');
    speelMetToetsen();
    expect(runs).toHaveLength(2);
    expect(runs[1].code).toContain('print("nieuw")');
    knop(/Stop/);
  });

  it('een lege editor draait niet, ook niet met Ctrl+Enter', async () => {
    await open();
    typ('  \n');
    expect(knop(/Uitvoeren/).disabled).toBe(true);
    speelMetToetsen();
    expect(runs).toHaveLength(0);
  });

  it('Stop laat het spelvenster los', async () => {
    await open();
    fireEvent.click(knop(/Uitvoeren/));
    fireEvent.click(knop(/Stop/));
    expect(gestopt).toEqual(['speeltuin']);
    knop(/Uitvoeren/);
  });

  it('toont wat het programma print, en bij een fout de melding erboven', async () => {
    await open();
    typ('import play\nprint(naam)');
    fireEvent.click(knop(/Uitvoeren/));
    act(() => runs[0].listeners.onStdout('hallo\n'));
    screen.getByText(/hallo/);
    act(() => runs[0].listeners.onError(NAAM_FOUT, false));
    screen.getByText(/Fout op regel 2/);
    knop(/Stop/); // een fout in de code stopt het spel niet
  });

  it('na een fout waarna niets meer draait, laat het ook het spelvenster los', async () => {
    await open();
    fireEvent.click(knop(/Uitvoeren/));
    act(() => runs[0].listeners.onError('Pyodide start niet', true));
    knop(/Uitvoeren/);
    expect(gestopt).toEqual(['speeltuin']);
  });
});

describe('andere code in de editor', () => {
  it('een voorbeeld vervangt de startcode zonder vraag, en stopt het spel', async () => {
    await open();
    fireEvent.click(knop(/Uitvoeren/));
    act(() => runs[0].listeners.onStdout('oude uitvoer\n'));
    fireEvent.click(knop(/Voorbeelden/));
    const voorbeeld = document.querySelector('[class*="presetItem"]') as HTMLButtonElement;
    await act(async () => fireEvent.click(voorbeeld));
    expect(dialoog.vragen).toEqual([]);
    expect(editor().value).not.toBe(DEFAULT_CODE_PLAY);
    expect(gestopt).toEqual(['speeltuin']);
    expect(screen.queryByText(/oude uitvoer/)).toBeNull();
  });

  it('eigen code gaat alleen weg na een ja', async () => {
    await open();
    typ('import play\nmijn = 1');
    dialoog.zeker = false;
    await act(async () => fireEvent.click(knop('Reset')));
    expect(dialoog.vragen).toHaveLength(1);
    expect(editor().value).toBe('import play\nmijn = 1');
    dialoog.zeker = true;
    await act(async () => fireEvent.click(knop('Reset')));
    expect(editor().value).toBe(DEFAULT_CODE_PLAY);
  });
});

describe('de melding van een fout', () => {
  // De console staat er altijd. Na andere code stond "Fout op regel 7" boven
  // code die die regel niet heeft.
  const metFout = async () => {
    await open();
    typ('import play\nprint(naam)');
    fireEvent.click(knop(/Uitvoeren/));
    act(() => runs[0].listeners.onError(NAAM_FOUT, false));
    screen.getByText(/Fout op regel 2/);
  };

  it('blijft staan na Stop: de code is dezelfde', async () => {
    await metFout();
    fireEvent.click(knop(/Stop/));
    screen.getByText(/Fout op regel 2/);
  });

  it('gaat weg na Reset', async () => {
    await metFout();
    await act(async () => fireEvent.click(knop('Reset')));
    expect(screen.queryByText(/Fout op regel 2/)).toBeNull();
  });

  it('gaat weg bij de andere bibliotheek', async () => {
    await metFout();
    fireEvent.click(screen.getByRole('combobox', { name: /Bibliotheek/ }));
    await act(async () => fireEvent.click(screen.getByRole('option', { name: /pygame-ce/ })));
    expect(screen.queryByText(/Fout op regel 2/)).toBeNull();
  });
});

describe('een gedeelde link', () => {
  const link = (code: string) => {
    const params = new URLSearchParams({ code: codeerDeelLink(code), mode: 'play' });
    window.history.replaceState(null, '', `/play/speeltuin#${params}`);
  };

  it('toont de code uit de link', async () => {
    link('import play\nprint("van een ander")');
    await open();
    await waitFor(() => expect(editor().value).toContain('van een ander'));
  });

  it('zegt dat hij niets bewaart als de leerling eigen werk heeft, en neemt de code over na een ja', async () => {
    const mijn = { code: 'import play\nmijn = 1', modus: 'play' };
    await neemOver(speeltuinOpslag, '/play/speeltuin', mijn);
    link('import play\nprint("van een ander")');
    await open();
    screen.getByText(/komt uit een link en wordt niet in deze browser bewaard/);
    await act(async () => fireEvent.click(knop('Bewaar deze code als de mijne')));
    expect(dialoog.vragen[0]).toMatch(/komt in de plaats van/);
    await waitFor(() => expect(screen.queryByText(/komt uit een link/)).toBeNull());
    expect(editor().value).toContain('van een ander');
  });
});
