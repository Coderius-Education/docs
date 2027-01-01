// @vitest-environment jsdom
import { HulpContext, PaneelContext } from '@coderius/shared/components/LesTabs/paneel';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PyRunner from '.';
import PyRunnerImpl, { type PyRunnerProps } from './PyRunnerImpl';

// Het oefenveld van algoritmes, zoals een leerling het gebruikt. Python is
// nagemaakt: wat de code doet, testen pyrunner-namespace.test.ts en de
// blokrunner met de echte.

vi.mock('@docusaurus/useBaseUrl', () => ({ default: (pad: string) => `/algoritmes${pad}` }));
vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

// Wat er staat tot het veld er is, en in de HTML van de build.
vi.mock('@docusaurus/BrowserOnly', () => ({
  default: ({ fallback }: { fallback: React.ReactNode }) => <>{fallback}</>,
}));

/** Wat de volgende run doet, en wat er tot nu toe draaide. */
const python = vi.hoisted(() => ({
  runs: [] as string[],
  pakketten: [] as string[],
  print: '',
  stderr: '',
  fout: null as string | null,
  laadFout: null as string | null,
  wacht: null as Promise<void> | null,
  plaatjes: [] as string[],
  bomen: '[]',
}));
vi.mock('./usePyodide', () => {
  let stdout = (_: string) => {};
  let stderr = (_: string) => {};
  const py = {
    setStdout: (o: { batched: (s: string) => void }) => {
      stdout = o.batched;
    },
    setStderr: (o: { batched: (s: string) => void }) => {
      stderr = o.batched;
    },
    loadPackage: async (namen: string[]) => {
      python.pakketten.push(...namen);
    },
    runPython: () => undefined,
    runPythonAsync: async (code: string) => {
      if (code.startsWith('_coderius_bomen')) return undefined;
      if (code.startsWith('import json')) return python.bomen;
      if (code.startsWith('_coderius_collect_plots')) return python.plaatjes;
      if (code.includes("matplotlib.use('AGG')")) return undefined;
      python.runs.push(code);
      if (python.print) stdout(python.print);
      if (python.stderr) stderr(python.stderr);
      if (python.wacht) await python.wacht;
      if (python.fout) throw new Error(python.fout);
      return undefined;
    },
  };
  return {
    warmupPyodide: () => {},
    hasPyodideStarted: () => true,
    loadPyodideOnce: async () => {
      if (python.laadFout) throw new Error(python.laadFout);
      return py;
    },
  };
});

const knop = (naam: string | RegExp) =>
  screen.getByRole('button', { name: naam }) as HTMLButtonElement;
const melding = () => document.querySelector('[data-fout-melding]');
const editor = () => screen.getByRole('textbox') as HTMLTextAreaElement;
const draai = () => act(async () => fireEvent.click(knop(/Voer uit/)));
const veld = (props: PyRunnerProps) => render(<PyRunnerImpl {...props} />);

beforeEach(() => {
  Object.assign(python, {
    runs: [],
    pakketten: [],
    print: '',
    stderr: '',
    fout: null,
    laadFout: null,
    wacht: null,
    plaatjes: [],
    bomen: '[]',
  });
});
afterEach(() => {
  cleanup();
});

describe('een programma draaien', () => {
  it('toont de startcode zonder de inspringing van de les, en draait wat de leerling typte', async () => {
    veld({ initialCode: '\n    x = 1\n    print(x)\n  ' });
    expect(editor().value).toBe('x = 1\nprint(x)');
    fireEvent.change(editor(), { target: { value: 'print(2)' } });
    python.print = '2';
    await draai();
    expect(python.runs).toEqual(['print(2)']);
    expect(document.querySelector('pre.stdout, pre[class*=stdout]')?.textContent).toBe('2\n');
    screen.getByText('Klaar');
  });

  it('tijdens een run staan de knoppen en de editor uit, en daarna weer aan', async () => {
    let klaar = () => {};
    python.wacht = new Promise((r) => {
      klaar = r;
    });
    veld({ initialCode: 'x = 1' });
    await draai();
    fireEvent.click(knop('… bezig'));
    for (const naam of ['… bezig', /Reset/, 'Stap voor stap'])
      expect(knop(naam).disabled).toBe(true);
    // Een textarea die uit staat, krijgt in een browser geen toetsen: ook
    // Ctrl+Enter begint dan geen tweede run.
    expect(editor().disabled).toBe(true);
    await act(async () => klaar());
    await screen.findByText('Klaar');
    expect(editor().disabled).toBe(false);
    expect(python.runs).toHaveLength(1);
  });

  it('Ctrl+Enter in de editor is Voer uit', async () => {
    veld({ initialCode: 'x = 1' });
    await act(async () => fireEvent.keyDown(editor(), { key: 'Enter', ctrlKey: true }));
    expect(python.runs).toEqual(['x = 1']);
  });

  it('draait de klaargezette code eerst, en toont die als de leerling erom vraagt', async () => {
    veld({ verborgen: 'knn', initialCode: 'x = 1' });
    await draai();
    expect(python.runs).toHaveLength(2);
    expect(python.runs[1]).toBe('x = 1');
    fireEvent.click(knop(/Klaargezette code/));
    const klaargezet = screen.getByLabelText(/al klaarstaat/) as HTMLTextAreaElement;
    expect(klaargezet.value).toBe(python.runs[0]);
    expect(klaargezet.readOnly).toBe(true);
  });
});

describe('een fout', () => {
  const NAAM =
    'Traceback (most recent call last):\n  File "<exec>", line 2, in <module>\nNameError: name \'y\' is not defined';

  it('staat boven het veld met zijn regel, en wat er geprint was blijft staan', async () => {
    veld({ initialCode: 'print(1)\nprint(y)' });
    python.print = 'een';
    python.fout = NAAM;
    await draai();
    expect(melding()?.textContent).toMatch(/Fout op regel 2: NameError/);
    screen.getByText('een');
    // De volgende run begint schoon.
    python.fout = null;
    await draai();
    expect(melding()).toBeNull();
  });

  it('bij het laden van Python geeft geen melding over de code', async () => {
    veld({ initialCode: 'print(1)' });
    python.laadFout = 'Kan pyodide.js niet laden';
    await draai();
    screen.getByText(/Kan pyodide.js niet laden/);
    expect(melding()).toBeNull();
    // En een tweede klik probeert het opnieuw.
    python.laadFout = null;
    await draai();
    screen.getByText('Klaar');
  });

  it('gaat weg met Reset, samen met de uitvoer', async () => {
    veld({ initialCode: 'print(1)\nprint(y)' });
    fireEvent.change(editor(), { target: { value: 'anders' } });
    python.print = 'een';
    python.fout = NAAM;
    await draai();
    fireEvent.click(knop(/Reset/));
    expect(editor().value).toBe('print(1)\nprint(y)');
    expect(melding()).toBeNull();
    expect(screen.queryByText('een')).toBeNull();
  });
});

describe('grafieken en bomen', () => {
  const GRAFIEK = 'import matplotlib.pyplot as plt\nplt.plot([1])';

  it('haalt matplotlib op en toont elke grafiek, ook twee dezelfde', async () => {
    const klacht = vi.spyOn(console, 'error').mockImplementation(() => {});
    python.plaatjes = ['QUJD', 'QUJD'];
    veld({ initialCode: GRAFIEK });
    await draai();
    expect(python.pakketten).toEqual(['matplotlib']);
    expect(screen.getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual([
      'Plot 1',
      'Plot 2',
    ]);
    expect(klacht).not.toHaveBeenCalled();
    klacht.mockRestore();
  });

  it('een veld zonder grafiek haalt matplotlib niet op', async () => {
    veld({ initialCode: 'x = 1' });
    await draai();
    expect(python.pakketten).toEqual([]);
  });
});

describe('in een les-tabblad', () => {
  const inTab = (hulp: React.ComponentProps<typeof HulpContext.Provider>['value'] = null) =>
    render(
      <PaneelContext.Provider value={() => {}}>
        <HulpContext.Provider value={hulp}>
          <PyRunnerImpl initialCode="x = 1" />
        </HulpContext.Provider>
      </PaneelContext.Provider>,
    );

  it('staat het vak voor de uitvoer er al voor de eerste run', async () => {
    inTab();
    screen.getByText(/De uitvoer verschijnt hier/);
    python.print = 'een';
    await draai();
    await waitFor(() => expect(screen.queryByText(/De uitvoer verschijnt hier/)).toBeNull());
  });

  it('Voer uit gaat van het antwoord terug naar de uitvoer', async () => {
    inTab({ tip: <p>de tip</p>, antwoord: <p>het antwoord</p>, naam: 'Antwoord' } as never);
    fireEvent.click(knop('Antwoord'));
    expect(screen.getByText('het antwoord').closest('[hidden]')).toBeNull();
    python.print = 'een';
    await draai();
    expect(screen.getByText('het antwoord').closest('[hidden]')).not.toBeNull();
    expect(screen.getByText('een').closest('[hidden]')).toBeNull();
  });

  it('staan de tip en het antwoord ook in de HTML van de build, dicht', () => {
    // De controle van de links zoekt ze daar.
    render(
      <HulpContext.Provider
        value={{ tip: <p>de tip</p>, antwoord: <a href="/les">de les</a> } as never}
      >
        <PyRunner initialCode="x = 1" />
      </HulpContext.Provider>,
    );
    screen.getByText(/wordt voorbereid/);
    for (const tekst of ['de tip', 'de les'])
      expect(screen.getByText(tekst).closest('[hidden]')).not.toBeNull();
  });
});
