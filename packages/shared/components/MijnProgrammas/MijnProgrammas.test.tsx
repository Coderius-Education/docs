// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Kast } from '../../oefenveld/opslag';
import { maakProgrammas } from '../../programmas/programmas';
import MijnProgrammas from './index';

// De dialogen (naam vragen, bevestigen) zijn eigen <dialog>-vensters; hier
// geeft de test het antwoord.
const antwoord = vi.hoisted(() => ({
  vraag: 'Vogel' as string | null,
  bevestig: true,
  meldingen: [] as string[],
}));
vi.mock('../../dialoog', () => ({
  vraag: async () => antwoord.vraag,
  bevestig: async () => antwoord.bevestig,
  meld: async (tekst: string) => {
    antwoord.meldingen.push(tekst);
  },
}));

beforeAll(() => {
  // jsdom kent showModal en close niet.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

function mapKast(): Kast {
  const m = new Map<string, unknown>();
  return {
    get: async (k) => m.get(k),
    set: async (k, v) => {
      m.set(k, structuredClone(v));
    },
    del: async (k) => {
      m.delete(k);
    },
  };
}

type Code = { code: string };
let programmas: ReturnType<typeof maakProgrammas<Code>>;
let geopend: Code[];

function toon(code: string, isStart = false) {
  return render(
    <MijnProgrammas<Code>
      programmas={programmas}
      huidig={{ code }}
      codeVan={(w) => w.code}
      werkVanCode={(c) => ({ code: c })}
      isStart={isStart}
      onOpen={(w) => geopend.push(w)}
    />,
  );
}

const knop = (naam: string | RegExp) => screen.getByRole('button', { name: naam, hidden: true });

beforeEach(() => {
  programmas = maakProgrammas<Code>({
    site: 'test',
    naam: 'test',
    delen: ['code'],
    kast: mapKast(),
  });
  geopend = [];
  antwoord.vraag = 'Vogel';
  antwoord.bevestig = true;
  antwoord.meldingen = [];
});
afterEach(cleanup);

describe("Mijn programma's", () => {
  it('bewaart wat er staat onder een naam en opent het weer', async () => {
    toon('print("vogel")');
    fireEvent.click(knop("Mijn programma's"));
    await screen.findByText(/nog geen programma's/);
    fireEvent.click(knop('Bewaar wat er nu staat'));
    await screen.findByText('Vogel');
    expect((await programmas.lijst())[0].werk).toEqual({ code: 'print("vogel")' });
    fireEvent.click(knop('Open Vogel'));
    await waitFor(() => expect(geopend).toEqual([{ code: 'print("vogel")' }]));
  });

  it('vraagt eerst als wat er staat nergens bewaard is', async () => {
    await programmas.bewaar('Oud', { code: 'oud' });
    toon('nieuw, niet bewaard');
    fireEvent.click(knop("Mijn programma's"));
    await screen.findByText('Oud');
    antwoord.bevestig = false;
    fireEvent.click(knop('Open Oud'));
    await new Promise((r) => setTimeout(r, 0));
    expect(geopend).toEqual([]);
    antwoord.bevestig = true;
    fireEvent.click(knop('Open Oud'));
    await waitFor(() => expect(geopend).toEqual([{ code: 'oud' }]));
  });

  it('verwijdert een programma', async () => {
    await programmas.bewaar('Weg', { code: 'x' });
    toon('x');
    fireEvent.click(knop("Mijn programma's"));
    await screen.findByText('Weg');
    fireEvent.click(knop('Verwijder Weg'));
    await screen.findByText(/nog geen programma's/);
    expect(await programmas.lijst()).toEqual([]);
  });

  it('zegt het als verwijderen niet lukte', async () => {
    // De lijst werd daarna opnieuw geladen, en dat haalde de melding weg.
    await programmas.bewaar('Vogel', { code: 'een' });
    toon('');
    fireEvent.click(knop("Mijn programma's"));
    await screen.findByText('Vogel');
    programmas.verwijder = async () => {
      throw new Error('opslag weg');
    };
    fireEvent.click(knop('Verwijder Vogel'));
    expect(await screen.findByText('Verwijderen lukte niet.')).toBeTruthy();
    expect(screen.getByText('Vogel')).toBeTruthy();
  });

  it('opent een .py-bestand, en meldt een ander bestand', async () => {
    const { container } = toon('', true);
    const invoer = container.ownerDocument.querySelector('input[type=file]') as HTMLInputElement;
    const kies = (bestand: File) => {
      Object.defineProperty(invoer, 'files', { value: [bestand], configurable: true });
      fireEvent.change(invoer);
    };
    kies(new File(['print(1)\r\n'], 'spel.py'));
    await waitFor(() => expect(geopend).toEqual([{ code: 'print(1)\n' }]));
    kies(new File(['x'], 'kat.png'));
    await waitFor(() => expect(antwoord.meldingen).toEqual(['kat.png is geen .py-bestand.']));
  });
});
