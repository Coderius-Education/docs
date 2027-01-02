// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// De pagina op het oude adres die het werk van vóór de verhuizing meegeeft. Het
// is een los script zonder build, en de enige weg naar dat werk: gaat er iets
// mis, dan ziet een leerling een lege lijst. oude-opslag.test.ts bewaakt dat de
// waarden gelijk zijn aan die van de nieuwe kant; hier doet de pagina het zelf.

const MAP = join(__dirname, 'oude-opslag/pagina');
const html = readFileSync(join(MAP, 'index.html'), 'utf8');
const script = readFileSync(join(MAP, 'overzetten.js'), 'utf8');
const NIEUW = 'https://informatica.coderius.nl';
const gegevens = {
  versie: 1,
  site: 'web',
  vak: 'informatica',
  pad: '/web/',
  naam: 'Web',
  regels: {
    localStorage: [
      { van: 'veld:', prefix: true, label: 'Oefenvelden' },
      { van: 'thema', label: 'Thema' },
    ],
  },
};

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const status = () => $('status').textContent;
const wacht = () => new Promise((r) => setTimeout(r, 0));
let luisteraars: [string, EventListener][] = [];

async function open(regels: object = gegevens, hostname = 'web.coderius.nl') {
  document.body.innerHTML = /<body>([\s\S]*?)<script/.exec(html)?.[1] ?? '';
  vi.stubGlobal('fetch', async () => ({ json: async () => regels }));
  const location = { hostname, protocol: 'https:', port: '' };
  new Function('location', script)(location);
  await vi.waitFor(() => expect(status()).not.toBe('Zoeken…'));
}

beforeEach(() => {
  localStorage.clear();
  const echt = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation(((type: string, f: EventListener) => {
    luisteraars.push([type, f]);
    echt(type, f);
  }) as never);
});
afterEach(() => {
  for (const [type, f] of luisteraars) window.removeEventListener(type, f);
  luisteraars = [];
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('de pagina Je werk overzetten', () => {
  it('toont wat er staat, per soort, en niets dat niet van de cursus is', async () => {
    localStorage.setItem('veld:1', 'a');
    localStorage.setItem('veld:2', 'b');
    localStorage.setItem('veld:', 'zonder naam');
    localStorage.setItem('iets-anders', 'x');
    await open();
    expect(status()).toBe('Dit staat nog in deze browser:');
    const rijen = Array.from($('lijst').children).map((li) =>
      Array.from(li.children).map((s) => s.textContent),
    );
    expect(rijen).toEqual([['Oefenvelden', '2 items']]);
    expect($('knoppen').hidden).toBe(false);
    expect(($('nieuw-adres') as HTMLAnchorElement).href).toBe(`${NIEUW}/web/`);
  });

  it('zegt het als er niets staat, en op het verkeerde adres', async () => {
    await open();
    expect(status()).toMatch(/staat geen werk van het oude adres/);
    expect($('knoppen').hidden).toBe(true);
    localStorage.setItem('thema', 'dark');
    await open(gegevens, 'informatica.coderius.nl');
    expect(status()).toMatch(/werkt alleen op het oude adres/);
    await open({ ...gegevens, versie: 2 });
    expect(status()).toMatch(/kon niet gelezen worden/);
  });

  it('geeft het werk aan het nieuwe adres, en alleen daaraan', async () => {
    localStorage.setItem('thema', 'dark');
    await open();
    const venster = { postMessage: vi.fn() };
    const openen = vi.spyOn(window, 'open').mockReturnValue(venster as unknown as Window);
    vi.useFakeTimers();
    $('overzetten').click();
    expect(openen).toHaveBeenCalledWith(`${NIEUW}/web/overzetten`, 'coderius-overzetten-web');
    const zeg = (type: string, origin = NIEUW, source: unknown = venster) =>
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { source: 'coderius-overzetten', type },
          origin,
          source: source as Window,
        }),
      );
    zeg('klaar', 'https://evil.test');
    zeg('klaar', NIEUW, window);
    expect(venster.postMessage).not.toHaveBeenCalled();
    zeg('klaar');
    expect(venster.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'coderius-oude-site',
        type: 'gegevens',
        site: 'web',
        localStorage: { thema: 'dark' },
      }),
      NIEUW,
    );
    zeg('ontvangen');
    expect(status()).toMatch(/Je werk staat nu op het nieuwe adres/);
    // De wachttijd loopt dan niet meer af met "Geen antwoord".
    vi.advanceTimersByTime(30_000);
    expect(status()).toMatch(/Je werk staat nu op het nieuwe adres/);
    expect($('uitleg-download').hidden).toBe(true);
  });

  it('wijst naar het bestand als het venster niet opent of niet antwoordt', async () => {
    localStorage.setItem('thema', 'dark');
    await open();
    const openen = vi.spyOn(window, 'open').mockReturnValue(null);
    $('overzetten').click();
    expect(status()).toMatch(/hield het nieuwe venster tegen/);
    expect($('uitleg-download').hidden).toBe(false);

    await open();
    openen.mockReturnValue({ postMessage: vi.fn() } as unknown as Window);
    vi.useFakeTimers();
    $('overzetten').click();
    vi.advanceTimersByTime(21_000);
    expect(status()).toMatch(/Geen antwoord van het nieuwe adres/);
    expect($('uitleg-download').hidden).toBe(false);
    vi.useRealTimers();
    await wacht();
  });
});
