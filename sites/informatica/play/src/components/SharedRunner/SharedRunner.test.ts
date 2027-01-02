// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Het ene spelvenster dat alle speeltuinen op een pagina delen, met een
// nagemaakte iframe-inhoud: wat Python daar doet, ziet alleen een browser.

type Gedeeld = typeof import('./index');
let gedeeld: Gedeeld;
let berichten: { type: string; requestId: number; code?: string }[];

// jsdom meldt een iframe geladen op het moment dat hij in de pagina komt; een
// browser doet dat later. Hier is hij geladen als de test het zegt.
let magLaden = false;
const maakElement = document.createElement.bind(document);
document.createElement = ((naam: string) => {
  const el = maakElement(naam);
  if (naam === 'iframe') {
    el.addEventListener('load', (e) => !magLaden && e.stopImmediatePropagation());
  }
  return el;
}) as typeof document.createElement;

const venster = () => document.querySelector('iframe') as HTMLIFrameElement;
function laad() {
  magLaden = true;
  venster().dispatchEvent(new Event('load'));
}
/** Vangt op wat de pagina aan het spelvenster stuurt. */
function luisterMee() {
  const post = (b: (typeof berichten)[number]) => berichten.push(b);
  Object.defineProperty(venster(), 'contentWindow', { value: { postMessage: post } });
}
const vanSpel = (data: object) => {
  const e = new MessageEvent('message', { data });
  Object.defineProperty(e, 'source', { value: venster().contentWindow });
  window.dispatchEvent(e);
};
function luisteraars() {
  return {
    onStdout: vi.fn(),
    onStderr: vi.fn(),
    onDone: vi.fn(),
    onError: vi.fn(),
    onPreempted: vi.fn(),
  };
}
const speel = (ownerId: string, listeners = luisteraars()) => {
  const slotEl = document.body.appendChild(document.createElement('div'));
  gedeeld.requestRun({
    ownerId,
    slotEl,
    code: `# ${ownerId}`,
    mode: 'play',
    lineOffset: 0,
    ingevoegd: [],
    listeners,
  });
  return listeners;
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.resetModules();
  document.body.replaceChildren();
  berichten = [];
  magLaden = false;
  gedeeld = await import('./index');
});
afterEach(() => vi.useRealTimers());

function metVenster() {
  gedeeld.schedule('import play');
  vi.advanceTimersByTime(300);
  luisterMee();
  laad();
}

describe('het gedeelde spelvenster', () => {
  it('maakt één venster voor alle speeltuinen op de pagina', () => {
    gedeeld.schedule('import play');
    gedeeld.schedule('import pygame');
    expect(document.querySelector('iframe')).toBeNull();
    vi.advanceTimersByTime(300);
    gedeeld.schedule('import play');
    vi.advanceTimersByTime(300);
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
    // Leerlingcode kan niet bij de opslag van de cursussen.
    expect(venster().getAttribute('sandbox')).not.toContain('allow-same-origin');
  });

  it('geeft de uitvoer aan wie er draait, en niet die van een vorige run', () => {
    metVenster();
    const a = speel('a');
    const eerste = berichten[0].requestId;
    vanSpel({ type: 'stdout', text: 'van a', requestId: eerste });
    expect(a.onStdout).toHaveBeenCalledWith('van a');

    const b = speel('b');
    expect(a.onPreempted).toHaveBeenCalledOnce();
    expect(berichten.map((m) => m.type)).toEqual(['run', 'stop', 'run']);
    vanSpel({ type: 'stdout', text: 'nog van a', requestId: eerste });
    expect(b.onStdout).not.toHaveBeenCalled();
    expect(a.onStdout).toHaveBeenCalledTimes(1);
  });

  it('een bericht van een ander venster telt niet', () => {
    metVenster();
    const a = speel('a');
    const data = { type: 'stdout', text: 'vals', requestId: berichten[0].requestId };
    window.dispatchEvent(new MessageEvent('message', { data, source: window }));
    expect(a.onStdout).not.toHaveBeenCalled();
  });

  it('Stop verbergt het venster, maar alleen voor wie er draait', () => {
    metVenster();
    speel('a');
    gedeeld.stop('b');
    expect(berichten).toHaveLength(1);
    gedeeld.stop('a');
    expect(berichten.at(-1)?.type).toBe('stop');
    expect(venster().style.visibility).toBe('hidden');
    expect(venster().getAttribute('aria-hidden')).toBe('true');
  });

  it('wie meteen na het laden op Speel klikt, krijgt zijn spel', () => {
    // Het venster komt een kwart seconde na het laden. Een klik daarvoor gaf
    // "SharedRunner not initialised yet — try again in a second." in de console.
    gedeeld.schedule('import play');
    const a = speel('a');
    expect(a.onError).not.toHaveBeenCalled();
    luisterMee();
    vi.advanceTimersByTime(300);
    expect(berichten).toEqual([]); // nog niet geladen: het bericht kwam nergens aan
    laad();
    expect(berichten.map((m) => [m.type, m.code])).toEqual([['run', '# a']]);
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
  });

  it('en wie dan eerst nog op Stop klikt, niet', () => {
    speel('a');
    gedeeld.stop('a');
    luisterMee();
    laad();
    expect(berichten).toEqual([]);
  });
});
