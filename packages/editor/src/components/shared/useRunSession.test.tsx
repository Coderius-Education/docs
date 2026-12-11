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
    ctx.setData('stand', `${id} draait`);
    ctx.emit({ kind: 'stdout', text: 'hallo\n' });
  },
  runFile: async () => {
    await wachtBijRun;
  },
  reset: () => {
    gereset.push(id);
  },
  dispose: () => {},
});
const gereset: string[] = [];

vi.mock('../../runners/registry', () => ({
  createRunner: async (id: string) => nepRunner(id),
}));

afterEach(() => {
  cleanup();
  wachtBijLaden = null;
  wachtBijRun = null;
});

describe('useRunSession', () => {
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
});
