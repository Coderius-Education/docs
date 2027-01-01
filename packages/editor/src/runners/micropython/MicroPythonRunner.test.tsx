// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OutputEvent, RunContext, RunnerHostProps } from '../types';
import { createMicroPythonRunner } from './MicroPythonRunner';

/** Een poort die nooit antwoordt, met een kabel die je eruit kunt trekken. */
function maakPoort() {
  let trekLos!: () => void;
  const readable = new ReadableStream<Uint8Array>({
    start: (c) => {
      trekLos = () => c.error(new Error('unplugged'));
    },
  });
  const poort = {
    readable,
    writable: new WritableStream<Uint8Array>(),
    open: async () => {},
    close: async () => {},
  };
  return { poort, trekLos };
}

const geefPoort = (requestPort: () => Promise<unknown>) =>
  Object.defineProperty(navigator, 'serial', { value: { requestPort }, configurable: true });

function start() {
  const runner = createMicroPythonRunner();
  const uitvoer: OutputEvent[] = [];
  const ctx: RunContext = {
    files: { 'main.py': 'print(1)' },
    entry: 'main.py',
    emit: (e) => uitvoer.push(e),
    setData: () => {},
    signal: new AbortController().signal,
  };
  const Knoppen = runner.ControlsComponent;
  if (!Knoppen) throw new Error('geen knoppen');
  render(<Knoppen {...({} as RunnerHostProps)} />);
  const tekst = () => uitvoer.map((e) => ('text' in e ? e.text : '')).join('');
  return { runner, ctx, tekst };
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'serial');
});

describe('een board in de Online Editor', () => {
  it('zegt het meteen als de kabel eruit gaat tijdens het uploaden', async () => {
    const { poort, trekLos } = maakPoort();
    geefPoort(async () => poort);
    const { runner, ctx, tekst } = start();
    fireEvent.click(screen.getByRole('button', { name: 'Verbinden met board' }));
    await screen.findByText('● verbonden');

    const klaar = runner.run(ctx);
    await vi.waitFor(() => expect(tekst()).toContain('bestanden uploaden'));
    setTimeout(trekLos, 300);
    await klaar;

    // Eerst stond er alleen "Uploaden mislukt: disconnected".
    expect(tekst()).toContain('De verbinding met het board viel weg.');
    await screen.findByText('○ niet verbonden');
  });

  it('noemt Thonny als een ander programma het board heeft', async () => {
    const { poort } = maakPoort();
    poort.open = async () => {
      throw new Error("Failed to execute 'open' on 'SerialPort': Failed to open serial port.");
    };
    geefPoort(async () => poort);
    const { runner, ctx, tekst } = start();
    await runner.run(ctx); // zonder board: zegt dat, en sluit de uitvoer aan
    fireEvent.click(screen.getByRole('button', { name: 'Verbinden met board' }));

    await vi.waitFor(() => expect(tekst()).toContain('Thonny'));
  });
});
