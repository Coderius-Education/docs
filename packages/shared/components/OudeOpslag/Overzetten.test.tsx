// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { zetCursus } from '../../nep-docusaurus/context';
import { BRON_NIEUW, BRON_OUD, oudeOrigin } from '../../oude-opslag';
import Overzetten from './Overzetten';

// De pagina /overzetten van een cursus. Wat er met de database gebeurt, staat
// in bewaar.test.ts; hier van wie de pagina werk aanneemt, en wat hij zegt.

const { bewaar } = vi.hoisted(() => ({ bewaar: vi.fn() }));
vi.mock('./bewaar', () => ({ bewaar }));
vi.mock('@docusaurus/Link', () => import('../../nep-docusaurus/Link'));

const REGELS = {
  localStorage: [{ van: 'code', label: 'Je code' }],
  indexedDB: [{ van: 'velden-oud', store: 'velden', naar: 'oefenvelden', label: 'Je oefenvelden' }],
};
const OUD = oudeOrigin('web', window.location);
const WERK = {
  source: BRON_OUD,
  type: 'gegevens',
  versie: 1,
  site: 'web',
  localStorage: { code: 'x = 1' },
  indexedDB: [],
};

let opener: { postMessage: ReturnType<typeof vi.fn> };
beforeEach(() => {
  zetCursus('web', { oudeOpslag: REGELS });
  opener = { postMessage: vi.fn() };
  window.opener = opener;
  bewaar.mockReset().mockResolvedValue({ nieuw: 1, bestond: 0 });
});
afterEach(() => {
  cleanup();
  window.opener = null;
});

const stand = () => document.querySelector('output') as HTMLOutputElement;

async function stuur(data: unknown, { origin = OUD, bron = opener as unknown } = {}) {
  const bericht = new MessageEvent('message', { data, origin });
  Object.defineProperty(bericht, 'source', { value: bron });
  await act(async () => void window.dispatchEvent(bericht));
}

async function kies(tekst: string, naam = 'web-werk.json') {
  const veld = screen.getByLabelText(/Kies dat bestand/);
  await act(async () => {
    fireEvent.change(veld, { target: { files: [new File([tekst], naam)] } });
    await new Promise((r) => setTimeout(r, 30));
  });
}

describe('werk dat de oude pagina stuurt', () => {
  it('meldt zich bij de oude pagina, bewaart het werk en zegt dat het er is', async () => {
    render(<Overzetten />);
    expect(stand().hidden).toBe(true);
    expect(opener.postMessage).toHaveBeenCalledWith({ source: BRON_NIEUW, type: 'klaar' }, OUD);
    await stuur(WERK);
    expect(bewaar.mock.calls[0][0].localStorage).toEqual([['coderius:web:code', 'x = 1']]);
    expect(stand().textContent).toContain('Overgezet: 1 item.');
    expect(opener.postMessage).toHaveBeenLastCalledWith(
      { source: BRON_NIEUW, type: 'ontvangen', aantal: 1 },
      OUD,
    );
  });

  it('neemt niets aan van een andere site, een ander venster of een andere cursus', async () => {
    render(<Overzetten />);
    await stuur(WERK, { origin: 'https://kwaad.example' });
    await stuur(WERK, { bron: {} });
    await stuur({ ...WERK, site: 'python' });
    expect(bewaar).not.toHaveBeenCalled();
    expect(stand().hidden).toBe(true);
  });

  it('neemt het maar één keer aan', async () => {
    render(<Overzetten />);
    await stuur(WERK);
    await stuur(WERK);
    expect(bewaar).toHaveBeenCalledOnce();
  });

  it('lukt bewaren niet, dan zegt hij dat en meldt hij de oude pagina niets', async () => {
    bewaar.mockRejectedValue(new Error('vol'));
    render(<Overzetten />);
    await stuur(WERK);
    expect(stand().textContent).toContain('Opslaan in deze browser lukte niet');
    expect(opener.postMessage).toHaveBeenCalledTimes(1);
  });
});

describe('werk uit een bestand', () => {
  it('bewaart het, en telt wat er al stond', async () => {
    bewaar.mockResolvedValue({ nieuw: 2, bestond: 1 });
    render(<Overzetten />);
    await kies(JSON.stringify(WERK));
    expect(stand().textContent).toContain('Overgezet: 2 items, 1 stond hier al.');
  });

  it.each([
    [{ nieuw: 0, bestond: 0 }, 'Er stond geen werk om over te zetten.'],
    [{ nieuw: 0, bestond: 3 }, 'Alles stond hier al.'],
    [{ nieuw: 1, bestond: 2 }, 'Overgezet: 1 item, 2 stonden hier al.'],
  ])('zegt bij %o: %s', async (telling, zin) => {
    bewaar.mockResolvedValue(telling);
    render(<Overzetten />);
    await kies(JSON.stringify(WERK));
    expect(stand().textContent).toContain(zin);
  });

  it('elke fout heeft een eigen zin: geen JSON, een andere cursus, geen opslag', async () => {
    // Eerst heette een volle opslag "Dit bestand kon niet gelezen worden."
    render(<Overzetten />);
    await kies('geen json');
    expect(stand().textContent).toBe('Dit bestand kon niet gelezen worden.');
    await kies(JSON.stringify({ ...WERK, site: 'python' }));
    expect(stand().textContent).toContain('Kies web-werk.json');
    bewaar.mockRejectedValue(new Error('vol'));
    await kies(JSON.stringify(WERK));
    expect(stand().textContent).toContain('Opslaan in deze browser lukte niet');
  });

  it('hetzelfde bestand nog eens kiezen kan: het veld is daarna leeg', async () => {
    render(<Overzetten />);
    const veld = screen.getByLabelText(/Kies dat bestand/);
    const leeg = vi.fn();
    Object.defineProperty(veld, 'value', { configurable: true, get: () => '', set: leeg });
    await kies(JSON.stringify(WERK));
    expect(leeg).toHaveBeenCalledWith('');
  });
});
