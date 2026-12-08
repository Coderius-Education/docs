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

const nepRunner = (id: string): Runner => ({
  id,
  label: id,
  languages: {},
  capabilities: { stop: false, preview: true, connect: false, autoRun: false },
  init: async (onState) => onState('ready'),
  run: async (ctx) => {
    ctx.setData('stand', `${id} draait`);
    ctx.emit({ kind: 'stdout', text: 'hallo\n' });
  },
  dispose: () => {},
});

vi.mock('../../runners/registry', () => ({
  createRunner: async (id: string) => nepRunner(id),
}));

afterEach(cleanup);

describe('useRunSession', () => {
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
});
