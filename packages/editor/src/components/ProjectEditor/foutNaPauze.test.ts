// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WACHT_NA_TYPEN_MS, meldingNu, useFoutNaPauze } from './foutNaPauze';

// De melding boven de editor bij een fout. Een website-project draait live
// mee met het typen, en halve code is telkens een fout: daar verandert de
// melding pas na een pauze (de keuze van de opdrachtgever, december 2026).
// Tijdens het typen blijft staan wat er stond: eerst ging hij bij de eerste
// toets weg en kwam hij terug, en sprong de code bij elke pauze op en neer.

const fout = { tekst: 'ReferenceError: x is not defined', soort: 'ReferenceError', regel: 2 };
const ander = { tekst: 'TypeError: y', soort: 'TypeError', regel: 5 };

describe('meldingNu', () => {
  it('een project dat niet live draait: meteen de fout van de run', () => {
    expect(meldingNu(fout, null, false, 0)).toEqual({ toon: fout, over: 0 });
    expect(meldingNu(null, fout, false, 0)).toEqual({ toon: null, over: 0 });
  });

  it('een live project: tijdens het typen blijft staan wat er stond', () => {
    expect(meldingNu(fout, null, true, 600)).toEqual({ toon: null, over: 1400 });
    expect(meldingNu(null, fout, true, 600)).toEqual({ toon: fout, over: 1400 });
    expect(meldingNu(ander, fout, true, 600).toon).toBe(fout);
  });

  it('een live project: na de pauze de fout van de laatste run, of niets', () => {
    expect(WACHT_NA_TYPEN_MS).toBe(2000);
    expect(meldingNu(fout, null, true, 2000)).toEqual({ toon: fout, over: 0 });
    expect(meldingNu(null, fout, true, 2000)).toEqual({ toon: null, over: 0 });
  });
});

describe('useFoutNaPauze', () => {
  afterEach(() => vi.useRealTimers());

  it('komt na de pauze, blijft tijdens het typen, en gaat na de pauze weg', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ f, files }) => useFoutNaPauze(f, true, files, 'a'), {
      initialProps: { f: fout as typeof fout | null, files: { 's.js': '1' } },
    });
    expect(result.current).toBeNull();
    act(() => {
      vi.advanceTimersByTime(WACHT_NA_TYPEN_MS);
    });
    expect(result.current).toEqual(fout);
    // De leerling typt; de live run begint zonder fout.
    rerender({ f: null, files: { 's.js': '12' } });
    expect(result.current).toEqual(fout);
    act(() => {
      vi.advanceTimersByTime(WACHT_NA_TYPEN_MS);
    });
    expect(result.current).toBeNull();
  });

  it('een ander project begint zonder melding', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ f, project, files }) => useFoutNaPauze(f, true, files, project),
      {
        initialProps: {
          f: fout as typeof fout | null,
          project: 'a',
          files: { x: '1' } as Record<string, string>,
        },
      },
    );
    act(() => {
      vi.advanceTimersByTime(WACHT_NA_TYPEN_MS);
    });
    expect(result.current).toEqual(fout);
    // De sessie begint het nieuwe project zonder fout; andere bestanden.
    rerender({ f: null, project: 'b', files: { y: '2' } });
    expect(result.current).toBeNull();
  });
});
