// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WACHT_NA_TYPEN_MS, useFoutNaPauze, wachtOpMelding } from './foutNaPauze';

// De melding boven de editor bij een fout. Een website-project draait live
// mee met het typen, en halve code is telkens een fout: daar komt de melding
// pas na een pauze (de keuze van de opdrachtgever, december 2026).

const fout = { tekst: 'ReferenceError: x is not defined', soort: 'ReferenceError', regel: 2 };

describe('wanneer de melding komt', () => {
  it('zonder fout geen melding', () => {
    expect(wachtOpMelding(null, false, 0)).toBeNull();
    expect(wachtOpMelding(null, true, 10_000)).toBeNull();
  });

  it('een project dat niet live draait: meteen, ook terwijl de leerling typt', () => {
    expect(wachtOpMelding(fout, false, 0)).toBe(0);
  });

  it('een live project: pas na twee seconden zonder typen', () => {
    // De live run komt 600 ms na de laatste toets; de melding wacht de rest.
    expect(wachtOpMelding(fout, true, 600)).toBe(WACHT_NA_TYPEN_MS - 600);
    expect(WACHT_NA_TYPEN_MS).toBe(2000);
    expect(wachtOpMelding(fout, true, 2000)).toBe(0);
    expect(wachtOpMelding(fout, true, 9000)).toBe(0);
  });
});

describe('useFoutNaPauze', () => {
  afterEach(() => vi.useRealTimers());

  it('de eerste toets na een pauze haalt de melding meteen weg', () => {
    vi.useFakeTimers();
    const eerst = { 'script.js': 'kapot()' };
    const { result, rerender } = renderHook(({ files }) => useFoutNaPauze(fout, true, files), {
      initialProps: { files: eerst },
    });
    expect(result.current).toBeNull();
    act(() => {
      vi.advanceTimersByTime(WACHT_NA_TYPEN_MS);
    });
    expect(result.current).toEqual(fout);
    // De leerling typt: dezelfde render, nog voor de live run.
    rerender({ files: { 'script.js': 'kapot(' } });
    expect(result.current).toBeNull();
  });
});
