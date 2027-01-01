import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { matomoForgetOptOut, matomoOptOut, matomoVolgStatus } from './matomo';

// De knop Bezwaar maken op de privacypagina. Matomo laadt async: bij een
// rechtstreeks bezoek was hij er nooit op het moment dat de knop keek, en dan
// zei de pagina dat er niets was om bezwaar tegen te maken, terwijl het bezoek
// wel telde.

let venster: { _paq?: unknown; Matomo?: unknown };
const laadMatomo = (uit = false) => {
  venster.Matomo = { getAsyncTracker: () => ({ isUserOptedOut: () => uit }) };
};

beforeEach(() => {
  vi.useFakeTimers();
  venster = {};
  vi.stubGlobal('window', venster);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('matomoVolgStatus', () => {
  it('meldt de stand zodra Matomo er is, niet eerder', () => {
    const gemeld = vi.fn();
    matomoVolgStatus(gemeld);
    vi.advanceTimersByTime(800);
    expect(gemeld).not.toHaveBeenCalled();
    laadMatomo();
    vi.advanceTimersByTime(300);
    expect(gemeld.mock.calls).toEqual([['active']]);
    // En kijkt daarna niet verder.
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is Matomo er al, dan komt de stand meteen', () => {
    laadMatomo(true);
    const gemeld = vi.fn();
    matomoVolgStatus(gemeld);
    expect(gemeld.mock.calls).toEqual([['opted-out']]);
  });

  it('zegt na vier seconden één keer dat hij er niet is', () => {
    const gemeld = vi.fn();
    matomoVolgStatus(gemeld);
    vi.advanceTimersByTime(20000);
    expect(gemeld.mock.calls).toEqual([['unavailable']]);
  });

  it('komt Matomo op een traag netwerk later, dan verschijnt de knop alsnog', () => {
    const gemeld = vi.fn();
    matomoVolgStatus(gemeld);
    vi.advanceTimersByTime(10000);
    laadMatomo();
    vi.advanceTimersByTime(500);
    expect(gemeld.mock.calls).toEqual([['unavailable'], ['active']]);
  });

  it('kijkt niet eindeloos, en stopt als de pagina weg is', () => {
    const stop = matomoVolgStatus(vi.fn());
    expect(vi.getTimerCount()).toBe(1);
    stop();
    expect(vi.getTimerCount()).toBe(0);
    matomoVolgStatus(vi.fn());
    vi.advanceTimersByTime(61000);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('bezwaar maken', () => {
  it('zegt het tegen Matomo, en doet niets zonder', () => {
    expect(() => matomoOptOut()).not.toThrow();
    const gezegd: unknown[] = [];
    venster._paq = gezegd;
    matomoOptOut();
    matomoForgetOptOut();
    expect(gezegd).toEqual([['optUserOut'], ['forgetUserOptOut']]);
  });
});
