// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Fout } from '../fout';
import type { OutputEvent, RunContext } from '../types';
import { createPlayRunner } from './PlayRunner';
import { VAN_EDITOR, VAN_SPELER } from './verbinding';

// De kant van de editor: het vak met de spelerpagina, en wat de leerling van
// een run ziet. De test is zelf de speler.

const runners: ReturnType<typeof createPlayRunner>[] = [];
afterEach(() => {
  for (const r of runners.splice(0)) r.dispose();
  cleanup();
  vi.useRealTimers();
});

function opzet() {
  const runner = createPlayRunner();
  runners.push(runner);
  const Vak = runner.PreviewComponent as React.ComponentType<{ session: never }>;
  const { container, unmount } = render(<Vak session={undefined as never} />);
  const iframe = container.querySelector('iframe') as HTMLIFrameElement;
  const venster = iframe.contentWindow as Window;
  const naarSpeler = vi.spyOn(venster, 'postMessage').mockImplementation(() => {});
  const zeg = (bericht: object, source: unknown = venster) =>
    act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { bron: VAN_SPELER, ...bericht },
          origin: window.location.origin,
          source: source as Window,
        }),
      );
    });
  const uit: OutputEvent[] = [];
  const fouten: (Fout | null)[] = [];
  const abort = new AbortController();
  const draai = () =>
    runner.run({
      files: { 'main.py': 'import play\nfout()' },
      entry: 'main.py',
      signal: abort.signal,
      emit: (e: OutputEvent) => uit.push(e),
      meldFout: (f: Fout | null) => fouten.push(f),
    } as unknown as RunContext);
  /** De berichten van deze soort aan de speler. */
  const gestuurd = (type: string) =>
    naarSpeler.mock.calls.map(([d]) => d as Record<string, unknown>).filter((d) => d.type === type);
  return { runner, iframe, unmount, zeg, uit, fouten, abort, draai, gestuurd };
}

describe('de runner van play', () => {
  // Het paneel heette Voorbeeld, het woord voor een website; met een spel
  // erin leek het of de IDE een website wilde tonen.
  it('noemt zijn paneel Spel, niet Voorbeeld', () => {
    const { runner } = opzet();
    expect(runner.previewLabel).toBe('Spel');
    expect(runner.capabilities.preview).toBe(true);
  });

  it('toont het spel pas als de speler er is', async () => {
    vi.useFakeTimers();
    const { iframe, zeg } = opzet();
    expect(screen.getByText('Speler laden…')).toBeTruthy();
    expect(iframe.style.visibility).toBe('hidden');
    // Een ander venster dat hetzelfde zegt, telt niet.
    await zeg({ type: 'hallo' }, window);
    await act(async () => void vi.advanceTimersByTime(300));
    expect(iframe.style.visibility).toBe('hidden');
    await zeg({ type: 'hallo' });
    await act(async () => void vi.advanceTimersByTime(300));
    expect(iframe.style.visibility).toBe('visible');
    expect(screen.queryByText('Speler laden…')).toBeNull();
  });

  it('zegt het als de speler niet laadt, in het vak en bij Uitvoeren', async () => {
    vi.useFakeTimers();
    const { draai } = opzet();
    const run = expect(draai()).rejects.toThrow(/De speler van play laadt niet/);
    await act(async () => void vi.advanceTimersByTime(21_000));
    await run;
    expect(screen.getByText(/De speler van play laadt niet/)).toBeTruthy();
  });

  it('wat het spel print is uitvoer, een fout is rood en krijgt de melding met de regel', async () => {
    const { zeg, draai, uit, fouten, gestuurd } = opzet();
    await zeg({ type: 'hallo' });
    const klaar = draai();
    await act(async () => {});
    expect(gestuurd('run')[0]).toMatchObject({ bron: VAN_EDITOR, entry: 'main.py' });
    const id = gestuurd('run')[0].id;
    await zeg({ type: 'uitvoer', id, tekst: 'hoi\n' });
    const melding =
      'Traceback (most recent call last):\n  File "main.py", line 2, in <module>\nNameError: name \'fout\' is not defined\n';
    await zeg({ type: 'fout', id, tekst: melding, einde: true });
    await klaar;
    expect(uit).toEqual([
      { kind: 'stdout', text: 'hoi\n' },
      { kind: 'stderr', text: melding },
    ]);
    expect(fouten).toEqual([expect.objectContaining({ soort: 'NameError', regel: 2 })]);
  });

  it('een spel loopt tot Stop, ook als het vak verdwijnt', async () => {
    for (const stop of ['abort', 'unmount'] as const) {
      const o = opzet();
      await o.zeg({ type: 'hallo' });
      let klaar = false;
      const run = o.draai().then(() => {
        klaar = true;
      });
      await act(async () => {});
      expect(klaar, stop).toBe(false);
      if (stop === 'abort') o.abort.abort();
      else o.unmount();
      await run;
      if (stop === 'abort') expect(o.gestuurd('stop')).toHaveLength(1);
      cleanup();
    }
  });
});
