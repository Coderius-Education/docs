// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { loadPyodideOnce } from './usePyodide';

// Houdt een schoolnetwerk pyodide.js tegen, dan mislukt het opwarmen bij het
// openen van de les. Het script bleef in de pagina staan: de klik op Voer uit
// vond het terug, wachtte op een load of error die al geweest was, en het
// veld bleef eindeloos op "Python wordt geladen" staan. In Chromium
// nagespeeld met een geblokkeerde /pyodide/pyodide.js.

const scripts = () => Array.from(document.head.querySelectorAll('script'));

afterEach(() => {
  for (const s of scripts()) s.remove();
  window.__pyodidePromise = undefined;
  window.loadPyodide = undefined;
});

describe('Pyodide laden na een mislukte poging', () => {
  it('een script dat niet laadt, meldt dat en gaat weg', async () => {
    const poging = loadPyodideOnce('/algoritmes/pyodide/');
    expect(scripts()).toHaveLength(1);
    scripts()[0].dispatchEvent(new Event('error'));
    await expect(poging).rejects.toThrow('Kan /algoritmes/pyodide/pyodide.js niet laden');
    expect(scripts()).toHaveLength(0);
  });

  it('de volgende poging begint opnieuw en kan slagen', async () => {
    const eerste = loadPyodideOnce('/algoritmes/pyodide/');
    scripts()[0].dispatchEvent(new Event('error'));
    await expect(eerste).rejects.toThrow();

    const pyodide = { naam: 'pyodide' };
    window.loadPyodide = (() => Promise.resolve(pyodide)) as unknown as typeof window.loadPyodide;
    const tweede = loadPyodideOnce('/algoritmes/pyodide/');
    expect(scripts()).toHaveLength(1);
    scripts()[0].dispatchEvent(new Event('load'));
    await expect(tweede).resolves.toBe(pyodide);
  });

  it('een tweede poging die ook mislukt, meldt dat ook', async () => {
    for (let i = 0; i < 2; i++) {
      const poging = loadPyodideOnce('/algoritmes/pyodide/');
      scripts()[0].dispatchEvent(new Event('error'));
      await expect(poging).rejects.toThrow('niet laden');
    }
  });
});
