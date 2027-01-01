// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PYODIDE_KWAM_NIET_AAN,
  type PyodideInterface,
  getPyodide,
  setPyodideBaseUrl,
  setPyodideLoader,
} from './PyodideProvider';

// Een haperend netwerk tijdens het laden. Kwam pyodide.asm.wasm niet aan, dan
// ving Pyodide die fout zelf en gaf het nooit meer antwoord: "Python laden…"
// bleef staan, en de knop Uitvoeren bleef uit.

const streaming = WebAssembly.instantiateStreaming;
const venster = window as unknown as { loadPyodide?: () => Promise<unknown> };
const pyodide = {} as PyodideInterface;

/** Zoals getInstantiateWasmFunc van Pyodide: een fout gaat naar de console, en verder niets. */
const zoalsPyodide = () =>
  new Promise((ok) => {
    WebAssembly.instantiateStreaming(Promise.resolve({} as Response), {}).then(
      () => ok(pyodide),
      () => {},
    );
  });

beforeEach(() => {
  setPyodideLoader(null);
  setPyodideBaseUrl('/ide/pyodide/');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  WebAssembly.instantiateStreaming = streaming;
  venster.loadPyodide = undefined;
  setPyodideLoader(null);
  document.head.innerHTML = '';
});

describe('getPyodide bij een haperend netwerk', () => {
  it('meldt een wasm die niet aankomt, en lukt bij de volgende poging', async () => {
    let hapert = true;
    const nepStreaming = (async () => {
      if (hapert) throw new TypeError('Failed to fetch');
      return {};
    }) as unknown as typeof WebAssembly.instantiateStreaming;
    WebAssembly.instantiateStreaming = nepStreaming;
    venster.loadPyodide = zoalsPyodide;
    await expect(getPyodide()).rejects.toThrow(PYODIDE_KWAM_NIET_AAN);
    // Het meekijken houdt op zodra het laden klaar is.
    expect(WebAssembly.instantiateStreaming).toBe(nepStreaming);
    hapert = false;
    expect(await getPyodide()).toBe(pyodide);
    expect(WebAssembly.instantiateStreaming).toBe(nepStreaming);
  });

  it('zegt in het Nederlands wat er mis is, ook als Pyodide geen Error gooit', async () => {
    venster.loadPyodide = () => Promise.reject({ status: 0 });
    await expect(getPyodide()).rejects.toThrow(PYODIDE_KWAM_NIET_AAN);
  });

  it('haalt pyodide.js opnieuw op als het script niet aankwam', async () => {
    const poging = getPyodide();
    const script = document.head.querySelector('script');
    script?.dispatchEvent(new Event('error'));
    await expect(poging).rejects.toThrow(PYODIDE_KWAM_NIET_AAN);
    expect(document.head.querySelector('script')).toBeNull();
    const tweede = getPyodide();
    venster.loadPyodide = async () => pyodide;
    document.head.querySelector('script')?.dispatchEvent(new Event('load'));
    expect(await tweede).toBe(pyodide);
  });
});
