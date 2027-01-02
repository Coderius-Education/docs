// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Runner } from '../../runners/types';
import { useRunSession } from './useRunSession';

// Wat een runner voor zijn paneel bewaart (session.data), is van één project
// en één runner. Het bleef staan bij het openen van een ander project: het
// paneel API van FastAPI toonde dan de endpoints van project A naast de code
// van project B. En na FastAPI, een Python-project en weer FastAPI stond de
// stand van de eerste runner er nog.

// Een run of het laden wacht hierop, als de test er een neerzet.
let wachtBijLaden: Promise<void> | null = null;
let wachtBijRun: Promise<void> | null = null;
// Een run met 'wacht' in main.py wacht hierop, ook als een andere run al klaar is.
let poort: Promise<void> = Promise.resolve();

const nepRunner = (id: string): Runner => ({
  id,
  label: id,
  languages: {},
  capabilities: { stop: false, preview: true, connect: false, autoRun: false },
  init: async (onState) => {
    await wachtBijLaden;
    onState('ready');
  },
  run: async (ctx) => {
    await wachtBijRun;
    if (ctx.files['main.py']?.includes('omvallen')) throw new Error('De speler laadt niet.');
    if (ctx.files['main.py']?.includes('wacht')) await poort;
    ctx.setData('stand', `${id} draait`);
    ctx.emit({ kind: 'stdout', text: 'hallo\n' });
    // Een spel dat elke frame omvalt: twee keer dezelfde fout, elk een nieuw object.
    if (ctx.files['main.py']?.includes('frame')) {
      for (let i = 0; i < 2; i++) {
        const f = { tekst: 'NameError: frame', soort: 'NameError', regel: 7, bestand: 'main.py' };
        gemeld.push(f);
        ctx.meldFout?.(f);
      }
    }
    if (ctx.files['main.py']?.includes('kapot')) {
      ctx.meldFout?.({
        tekst: 'NameError: kapot',
        soort: 'NameError',
        regel: 1,
        bestand: 'main.py',
      });
    }
  },
  runFile: async (ctx) => {
    await wachtBijRun;
    // Een script dat zichzelf stopt (sys.exit()): geen fout, wel een melding van null.
    if (ctx.files[ctx.entry]?.includes('stopt')) ctx.meldFout?.(null);
    if (ctx.files[ctx.entry]?.includes('kapot')) {
      ctx.meldFout?.({ tekst: 'NameError: x', soort: 'NameError', regel: 3, bestand: ctx.entry });
    }
  },
  reset: () => {
    gereset.push(id);
  },
  dispose: () => {},
});
const gereset: string[] = [];
const gemeld: object[] = [];

vi.mock('../../runners/registry', () => ({
  createRunner: async (id: string) => nepRunner(id),
}));

afterEach(() => {
  cleanup();
  wachtBijLaden = null;
  wachtBijRun = null;
});

describe('useRunSession', () => {
  // De melding boven de editor bij een fout: een nieuwe run begint zonder,
  // want "Fout op regel 1" stond anders boven code waarin hij al weg was.
  // Een script naast de app laat hem staan; een ander project niet.
  it('houdt de fout van de run vast tot de volgende run of een ander project', async () => {
    const { result } = renderHook(() => useRunSession('python'));
    await waitFor(() => expect(result.current.runner).not.toBeNull());
    expect(result.current.fout).toBeNull();
    await act(() => result.current.run({ 'main.py': 'kapot' }, 'main.py'));
    expect(result.current.fout).toMatchObject({ soort: 'NameError', regel: 1 });
    await act(() => result.current.runFile({ 'b.py': '' }, 'b.py'));
    expect(result.current.fout).not.toBeNull();
    await act(() => result.current.run({ 'main.py': 'heel' }, 'main.py'));
    expect(result.current.fout).toBeNull();
    await act(() => result.current.run({ 'main.py': 'kapot' }, 'main.py'));
    act(() => result.current.reset());
    expect(result.current.fout).toBeNull();
  });

  it('een script dat zichzelf stopt, laat de melding van de app staan', async () => {
    const { result } = renderHook(() => useRunSession('fastapi'));
    await waitFor(() => expect(result.current.runner).not.toBeNull());
    await act(() => result.current.run({ 'main.py': 'kapot' }, 'main.py'));
    const vanApp = result.current.fout;
    expect(vanApp).toMatchObject({ bestand: 'main.py' });
    await act(() => result.current.runFile({ 'b.py': 'stopt' }, 'b.py'));
    expect(result.current.fout).toBe(vanApp);
  });

  it('dezelfde fout nog eens geeft geen nieuw object', async () => {
    const { result } = renderHook(() => useRunSession('python'));
    await waitFor(() => expect(result.current.runner).not.toBeNull());
    gemeld.length = 0;
    await act(() => result.current.run({ 'main.py': 'frame' }, 'main.py'));
    expect(gemeld).toHaveLength(2);
    expect(result.current.fout).toBe(gemeld[0]);
  });

  it('de melding van een script gaat weg als het script opnieuw draait', async () => {
    const { result } = renderHook(() => useRunSession('fastapi'));
    await waitFor(() => expect(result.current.runner).not.toBeNull());
    await act(() => result.current.runFile({ 'b.py': 'kapot' }, 'b.py'));
    expect(result.current.fout).toMatchObject({ bestand: 'b.py', regel: 3 });
    await act(() => result.current.runFile({ 'b.py': 'heel' }, 'b.py'));
    expect(result.current.fout).toBeNull();
  });

  it('een script dat al vervangen is, zet geen melding boven het nieuwe', async () => {
    const { result } = renderHook(() => useRunSession('fastapi'));
    await waitFor(() => expect(result.current.runner).not.toBeNull());
    let klaar = () => {};
    wachtBijRun = new Promise<void>((r) => {
      klaar = r;
    });
    let oud: Promise<void> = Promise.resolve();
    act(() => {
      oud = result.current.runFile({ 'b.py': 'kapot' }, 'b.py');
    });
    await waitFor(() => expect(result.current.naastRunning).toBe(true));
    wachtBijRun = null;
    await act(() => result.current.runFile({ 'b.py': 'heel' }, 'b.py'));
    klaar();
    await act(() => oud);
    expect(result.current.fout).toBeNull();
  });

  it('een run die al vervangen is, zet geen melding boven de nieuwe', async () => {
    const { result } = renderHook(() => useRunSession('python'));
    await waitFor(() => expect(result.current.runner).not.toBeNull());
    let klaar = () => {};
    poort = new Promise<void>((r) => {
      klaar = r;
    });
    let oud: Promise<void> = Promise.resolve();
    act(() => {
      oud = result.current.run({ 'main.py': 'kapot, wacht' }, 'main.py');
    });
    // De oude run loopt al (Python op de hoofdthread stopt niet), dan pas de nieuwe.
    await waitFor(() => expect(result.current.running).toBe(true));
    await act(() => result.current.run({ 'main.py': 'heel' }, 'main.py'));
    expect(result.current.fout).toBeNull();
    klaar();
    await act(() => oud);
    expect(result.current.fout).toBeNull();
  });

  // Na een wissel van project bleef de knop van het script op Bezig… staan,
  // en praatte een script met de app van het vorige project.
  it('reset stopt een script naast het programma, en zegt het de runner', async () => {
    let klaar = () => {};
    const { result } = renderHook(() => useRunSession('fastapi'));
    await waitFor(() => expect(result.current.runner).not.toBeNull());
    wachtBijRun = new Promise<void>((r) => {
      klaar = r;
    });
    let loopt: Promise<void> = Promise.resolve();
    act(() => {
      loopt = result.current.runFile({ 'b.py': '' }, 'b.py');
    });
    await waitFor(() => expect(result.current.naastRunning).toBe(true));
    act(() => result.current.reset());
    expect(result.current.naastRunning).toBe(false);
    expect(gereset).toContain('fastapi');
    klaar();
    await act(() => loopt);
    expect(result.current.naastRunning).toBe(false);
  });

  it('reset leegt de console en de data van de runner', async () => {
    const { result } = renderHook(() => useRunSession('fastapi'));
    await waitFor(() => expect(result.current.runner).not.toBeNull());
    await act(() => result.current.run({ 'main.py': '' }, 'main.py'));
    expect(result.current.data).toEqual({ stand: 'fastapi draait' });
    expect(result.current.events).toHaveLength(1);

    act(() => result.current.reset());
    expect(result.current.data).toEqual({});
    expect(result.current.events).toEqual([]);
  });

  it('clear leegt alleen de console: het voorbeeld blijft staan tot de nieuwe run', async () => {
    const { result } = renderHook(() => useRunSession('fastapi'));
    await waitFor(() => expect(result.current.runner).not.toBeNull());
    await act(() => result.current.run({ 'main.py': '' }, 'main.py'));
    act(() => result.current.clear());
    expect(result.current.events).toEqual([]);
    expect(result.current.data).toEqual({ stand: 'fastapi draait' });
  });

  it('een andere runner begint zonder de data van de vorige', async () => {
    const { result, rerender } = renderHook(({ id }) => useRunSession(id), {
      initialProps: { id: 'fastapi' },
    });
    await waitFor(() => expect(result.current.runner?.id).toBe('fastapi'));
    await act(() => result.current.run({ 'main.py': '' }, 'main.py'));
    rerender({ id: 'python' });
    await waitFor(() => expect(result.current.runner?.id).toBe('python'));
    expect(result.current.data).toEqual({});
  });

  // De leerling drukt op Uitvoeren in project A en opent, terwijl FastAPI nog
  // laadt of de run nog loopt, project B. De run van A liep door: zijn
  // endpoints en "Je app draait" stonden daarna in project B.
  it.each([
    ['tijdens het laden', 'laden'],
    ['tijdens de run', 'run'],
  ])('een run van het vorige project zet %s niets meer neer', async (_naam, moment) => {
    let klaar = () => {};
    const wacht = new Promise<void>((los) => {
      klaar = los;
    });
    if (moment === 'laden') wachtBijLaden = wacht;
    else wachtBijRun = wacht;
    const { result } = renderHook(() => useRunSession('fastapi'));
    await waitFor(() => expect(result.current.runner).not.toBeNull());
    let run = Promise.resolve();
    act(() => {
      run = result.current.run({ 'main.py': '' }, 'main.py');
    });
    if (moment === 'run') await waitFor(() => expect(result.current.running).toBe(true));

    act(() => result.current.reset());
    expect(result.current.running).toBe(false);
    await act(async () => {
      klaar();
      await run;
    });
    expect(result.current.data).toEqual({});
    expect(result.current.events).toEqual([]);
    expect(result.current.running).toBe(false);

    // In het nieuwe project werkt Uitvoeren gewoon.
    await act(() => result.current.run({ 'main.py': '' }, 'main.py'));
    expect(result.current.data).toEqual({ stand: 'fastapi draait' });
  });

  it('valt de runner zelf om, dan zegt de uitvoer waarom en kan het opnieuw', async () => {
    // Anders doet Uitvoeren voor de leerling niets.
    const { result } = renderHook(() => useRunSession('python'));
    await waitFor(() => expect(result.current.runner).not.toBeNull());
    await act(() => result.current.run({ 'main.py': 'omvallen' }, 'main.py'));
    expect(result.current.events).toContainEqual(
      expect.objectContaining({ kind: 'stderr', text: 'De speler laadt niet.\n' }),
    );
    expect(result.current.running).toBe(false);
    await act(() => result.current.run({ 'main.py': 'heel' }, 'main.py'));
    expect(result.current.events).toContainEqual(
      expect.objectContaining({ kind: 'stdout', text: 'hallo\n' }),
    );
  });
});
