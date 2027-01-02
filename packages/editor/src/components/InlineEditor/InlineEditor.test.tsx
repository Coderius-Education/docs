// @vitest-environment jsdom
import { PaneelContext } from '@coderius/shared/components/LesTabs/paneel';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Runner } from '../../runners/types';
import InlineEditorImpl from './InlineEditorImpl';

// Het kleine veld van de Online Editor in een les, zoals op Plakken van ctf: de
// code die de leerling plakt, draaien, en er de volgende keer weer zijn. Alleen
// Monaco en de runner zijn nagemaakt.

const wereld = vi.hoisted(() => ({
  runs: [] as { files: Record<string, string>; entry: string; setup?: string }[],
  sneltoets: null as null | (() => void),
  live: false,
}));
vi.mock('../../lib/siteId', () => ({ useSiteId: () => 'ctf' }));
vi.mock('../../monaco/MonacoPane', async () => {
  const { useEffect } = await import('react');
  return {
    default: function Nep({
      value,
      onChange,
      onMount,
      path,
    }: {
      value: string;
      onChange?: (v: string) => void;
      onMount: (e: object, m: object) => void;
      path: string;
    }) {
      useEffect(() => {
        onMount(
          {
            addCommand: (_toets: number, doe: () => void) => {
              wereld.sneltoets = doe;
            },
          },
          { KeyMod: {}, KeyCode: {} },
        );
      }, []);
      return (
        <textarea
          aria-label="code"
          data-pad={path}
          readOnly={!onChange}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
        />
      );
    },
  };
});
vi.mock('../../runners/registry', () => ({
  RUNNER_META: { python: { label: 'Python', description: '' } },
  createRunner: async (): Promise<Runner> => ({
    id: 'python',
    label: 'Python',
    languages: {},
    capabilities: { stop: false, preview: false, connect: false, autoRun: wereld.live },
    init: async (onState) => onState('ready'),
    run: async ({ files, entry, setup, emit }) => {
      wereld.runs.push({ files: { ...files }, entry, setup });
      emit({ kind: 'stdout', text: `uitvoer ${wereld.runs.length}\n` });
    },
    dispose: () => {},
  }),
}));

beforeEach(() => {
  localStorage.clear();
  Object.assign(wereld, { runs: [], sneltoets: null, live: false });
});
afterEach(cleanup);

const code = () => screen.getByLabelText('code') as HTMLTextAreaElement;
const typ = (value: string) => fireEvent.change(code(), { target: { value } });
const knop = (naam: RegExp) => screen.getByRole('button', { name: naam }) as HTMLButtonElement;
const wacht = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));
const open = async (props: Partial<React.ComponentProps<typeof InlineEditorImpl>> = {}) => {
  const uit = render(<InlineEditorImpl runner="python" code="# Plak hier" {...props} />);
  await waitFor(() => expect(knop(/Uitvoeren/).disabled).toBe(false));
  return uit;
};

describe('het kleine veld van de Online Editor', () => {
  it('draait wat de leerling plakte, met de knop en met Ctrl+Enter', async () => {
    await open({ hiddenSetup: 'x = 1' });
    typ('print("flag")');
    fireEvent.click(knop(/Uitvoeren/));
    expect(await screen.findByText(/uitvoer 1/)).toBeTruthy();
    expect(wereld.runs[0]).toEqual({
      files: { 'main.py': 'print("flag")' },
      entry: 'main.py',
      setup: 'x = 1',
    });
    typ('print(2)');
    await act(async () => wereld.sneltoets?.());
    // De uitvoer van de vorige run is weg.
    expect(await screen.findByText(/uitvoer 2/)).toBeTruthy();
    expect(screen.queryByText(/uitvoer 1/)).toBeNull();
    expect(wereld.runs[1].files['main.py']).toBe('print(2)');
  });

  it('bewaart de code onder zijn eigen sleutel, tot Reset', async () => {
    const eerste = await open({ persistKey: 'ctf-plakken' });
    typ('mijn code');
    await wacht(350);
    eerste.unmount();
    const tweede = await open({ persistKey: 'ctf-plakken' });
    expect(code().value).toBe('mijn code');
    fireEvent.click(knop(/Reset/));
    expect(code().value).toBe('# Plak hier');
    await wacht(350);
    tweede.unmount();
    await open({ persistKey: 'ctf-plakken' });
    expect(code().value).toBe('# Plak hier');
    expect(localStorage.length).toBe(0);
  });

  it('zonder sleutel bewaart het niets, en kapotte of oude opslag telt niet', async () => {
    const eerste = await open();
    typ('weg na herladen');
    await wacht(350);
    expect(localStorage.length).toBe(0);
    eerste.unmount();

    const tweede = await open({ persistKey: 'p' });
    typ('x');
    await wacht(350);
    tweede.unmount();
    const sleutel = localStorage.key(0) as string;
    for (const inhoud of ['{kapot', 'null', '{"oud.py":"x"}']) {
      localStorage.setItem(sleutel, inhoud);
      const veld = await open({ persistKey: 'p' });
      expect(code().value, inhoud).toBe('# Plak hier');
      veld.unmount();
    }
  });

  it('met meer bestanden heeft elk zijn tabblad, en draait het eerste', async () => {
    await open({ code: undefined, files: { 'start.py': 'import hulp', 'hulp.py': 'y = 2' } });
    fireEvent.click(screen.getByRole('tab', { name: 'hulp.py' }));
    expect(code().value).toBe('y = 2');
    typ('y = 3');
    fireEvent.click(screen.getByRole('tab', { name: 'start.py' }));
    expect(code().value).toBe('import hulp');
    fireEvent.click(knop(/Uitvoeren/));
    await waitFor(() => expect(wereld.runs).toHaveLength(1));
    expect(wereld.runs[0]).toMatchObject({
      entry: 'start.py',
      files: { 'start.py': 'import hulp', 'hulp.py': 'y = 3' },
    });
  });

  it('twee velden op een pagina delen hun bestand in Monaco niet', async () => {
    render(
      <>
        <InlineEditorImpl runner="python" code="a" />
        <InlineEditorImpl runner="python" code="b" />
      </>,
    );
    const paden = screen.getAllByLabelText('code').map((e) => e.dataset.pad);
    expect(new Set(paden).size).toBe(2);
    await waitFor(() => expect(wereld.sneltoets).not.toBeNull());
  });

  it('alleen lezen: geen Reset, en typen doet niets', async () => {
    await open({ readOnly: true });
    expect(screen.queryByRole('button', { name: /Reset/ })).toBeNull();
    typ('x');
    expect(code().value).toBe('# Plak hier');
  });

  it('een runner die meeloopt, draait als de leerling even stopt met typen', async () => {
    wereld.live = true;
    await open({ autoRun: true });
    typ('een');
    typ('een twee');
    await wacht(700);
    expect(wereld.runs.at(-1)?.files['main.py']).toBe('een twee');
    expect(wereld.runs.some((r) => r.files['main.py'] === 'een')).toBe(false);
  });

  it('in een les-tabblad groeit de uitvoer niet mee', async () => {
    // Plakken was na negen regels uitvoer te lang voor het scherm.
    const { container } = render(
      <PaneelContext.Provider value={() => {}}>
        <InlineEditorImpl runner="python" code="" />
      </PaneelContext.Provider>,
    );
    await waitFor(() => expect(knop(/Uitvoeren/).disabled).toBe(false));
    expect(container.querySelector('[class*="outputVast"]')).not.toBeNull();
  });
});
