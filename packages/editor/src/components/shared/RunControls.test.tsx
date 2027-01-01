// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RunSessionApi, Runner } from '../../runners/types';
import RunControls from './RunControls';

// FastAPI had Stop aan voor de hele runner, en dan stond hij er ook tijdens
// Uitvoeren, waar hij niets deed. Hij hoort bij een script naast de app.
const sessie = (running: boolean): RunSessionApi =>
  ({
    runner: {
      capabilities: { stop: false, preview: true, connect: false, autoRun: false },
    } as Runner,
    runnerState: running ? 'running' : 'ready',
    stateDetail: null,
    running,
    naastRunning: false,
    events: [],
    data: {},
    run: vi.fn(),
    runFile: vi.fn(),
    stop: vi.fn(),
    clear: vi.fn(),
    reset: vi.fn(),
  }) as unknown as RunSessionApi;

afterEach(cleanup);

describe('RunControls', () => {
  it('zonder Stop in de runner staat er tijdens Uitvoeren geen Stop', () => {
    render(
      <RunControls
        session={sessie(true)}
        onRun={() => {}}
        naast={{ bestand: 'b.py', onRun: () => {}, bezig: false }}
      />,
    );
    expect(screen.queryByRole('button', { name: /Stop/ })).toBeNull();
  });

  it('een script dat naast de app draait, heeft een Stop', () => {
    render(
      <RunControls
        session={sessie(true)}
        onRun={() => {}}
        naast={{ bestand: 'b.py', onRun: () => {}, bezig: true }}
      />,
    );
    expect(screen.getByRole('button', { name: /Stop/ })).toBeTruthy();
  });
});
