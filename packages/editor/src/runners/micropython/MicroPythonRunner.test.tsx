// @vitest-environment jsdom
import { BoardFS } from '@coderius/shared/micropython/bestanden';
import { SerialClient } from '@coderius/shared/micropython/serial';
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
  vi.restoreAllMocks();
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

  it('tijdens het uploaden gaat er niets anders naar het board, en dat zegt hij', async () => {
    // Nog een keer Ctrl+Enter onderbrak het uploaden met Ctrl-C: dan mislukten
    // ze allebei. En een regel uit het veld onder de uitvoer verdween stil.
    const { poort, trekLos } = maakPoort();
    geefPoort(async () => poort);
    const { runner, ctx, tekst } = start();
    expect(runner.eenRunTegelijk).toBe(true);
    const Veld = runner.InputComponent;
    if (!Veld) throw new Error('geen veld');
    render(<Veld {...({} as RunnerHostProps)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Verbinden met board' }));
    await screen.findByText('● verbonden');
    const klaar = runner.run(ctx);
    await vi.waitFor(() => expect(tekst()).toContain('bestanden uploaden'));
    // Even wachten tot de eerste opdracht echt loopt.
    await new Promise((r) => setTimeout(r, 20));

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'print(1)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Stuur' }));
    await vi.waitFor(() => expect(tekst()).toContain('Het board is nog met iets anders bezig.'));
    trekLos();
    await klaar;
  });

  describe('een ander project terwijl het eerste nog uploadt', () => {
    /** Wat het board te horen krijgt; het eerste bestand blijft onderweg tot `los`. */
    async function tijdensUploaden() {
      const log: string[] = [];
      let los = () => {};
      const onderweg = new Promise<void>((r) => {
        los = r;
      });
      vi.spyOn(SerialClient.prototype, 'interrupt').mockImplementation(async () => {
        log.push('ctrl-c');
      });
      vi.spyOn(SerialClient.prototype, 'softReboot').mockImplementation(async () => {
        log.push('herstart');
      });
      vi.spyOn(BoardFS.prototype, 'writeFile').mockImplementation(async (pad, inhoud) => {
        log.push(
          `${pad}: ${typeof inhoud === 'string' ? inhoud : new TextDecoder().decode(inhoud)}`,
        );
        await onderweg;
      });
      geefPoort(async () => maakPoort().poort);
      const { runner, ctx } = start();
      fireEvent.click(screen.getByRole('button', { name: 'Verbinden met board' }));
      await screen.findByText('● verbonden');
      const eerste = runner.run(ctx);
      await vi.waitFor(() => expect(log).toHaveLength(2));
      return { runner, ctx, log, los, eerste };
    }
    const EEN = ['ctrl-c', '/main.py: print(1)'];

    it('wacht tot het board de bestanden heeft', async () => {
      // De Ctrl-C van de tweede run brak het uploaden af, en dan mislukten ze
      // allebei: op het board stond een half project. Voor het eerste project
      // herstart het board niet meer: de Ctrl-C van het tweede komt er meteen
      // achteraan, en tijdens een herstart kan die verloren gaan.
      const { runner, ctx, log, los, eerste } = await tijdensUploaden();
      const uitvoer: string[] = [];
      const tweede = runner.run({
        ...ctx,
        files: { 'main.py': 'print(2)' },
        emit: (e) => void ('text' in e && uitvoer.push(e.text)),
      });
      await new Promise((r) => setTimeout(r, 0));
      expect(log).toEqual(EEN);
      expect(uitvoer).toEqual(['Het vorige uploaden loopt nog. Even wachten…\n']);

      los();
      await Promise.all([eerste, tweede]);
      expect(log).toEqual([...EEN, 'ctrl-c', '/main.py: print(2)', 'herstart']);
    });

    it('en doet niets meer als de leerling intussen op Stop drukt', async () => {
      const { runner, ctx, log, los, eerste } = await tijdensUploaden();
      const stop = new AbortController();
      const tweede = runner.run({ ...ctx, signal: stop.signal });
      stop.abort();
      los();
      await Promise.all([eerste, tweede]);
      expect(log).toEqual(EEN);
    });
  });

  it('valt het board weg vlak voor de herstart, dan zegt hij dat in het Nederlands', async () => {
    vi.spyOn(BoardFS.prototype, 'writeFile').mockResolvedValue();
    vi.spyOn(SerialClient.prototype, 'softReboot').mockRejectedValue(new Error('not connected'));
    geefPoort(async () => maakPoort().poort);
    const { runner, ctx, tekst } = start();
    fireEvent.click(screen.getByRole('button', { name: 'Verbinden met board' }));
    await screen.findByText('● verbonden');
    await runner.run(ctx);
    expect(tekst()).toContain('Uploaden mislukt. Er is geen board verbonden.');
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
