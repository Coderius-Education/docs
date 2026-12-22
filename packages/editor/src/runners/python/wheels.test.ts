import { mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PYODIDE_DIR } from '@coderius/python-runner/pyodide-in-node';
import { siteDir } from '@coderius/shared/sites';
import { describe, expect, it, vi } from 'vitest';
import { laadPakketten } from './pakketten';
import { type PyodideMetWheels, laadWheels, metAfhankelijkheden } from './wheels';

const packages = {
  fastapi: { name: 'fastapi', depends: ['pydantic', 'starlette'] },
  pydantic: { name: 'pydantic', depends: ['pydantic_core'] },
  starlette: { name: 'starlette', depends: [] },
  'pydantic-core': { name: 'pydantic_core', depends: [] },
};

/** Een Pyodide waar een wheel de eerste keren niet aankomt. */
function nep(hapert: Record<string, number>) {
  const gevraagd: string[][] = [];
  const pyodide: PyodideMetWheels = {
    lockfile: { packages },
    loadedPackages: {},
    async loadPackage(namen) {
      gevraagd.push(namen);
      for (const naam of namen) {
        if ((hapert[naam] ?? 0) > 0) hapert[naam] -= 1;
        else if (pyodide.loadedPackages)
          pyodide.loadedPackages[packages[naam as keyof typeof packages].name] = 'x';
      }
    },
  };
  return { pyodide, gevraagd };
}

describe('laadWheels', () => {
  it('noemt een pakket met alles waar het van afhangt', () => {
    expect(metAfhankelijkheden(packages, ['fastapi']).sort()).toEqual(
      ['fastapi', 'pydantic', 'pydantic-core', 'starlette'].sort(),
    );
  });

  it('vraagt een bestand dat niet aankwam nog een keer, en alleen dat', async () => {
    const { pyodide, gevraagd } = nep({ 'pydantic-core': 1 });
    expect(await laadWheels(pyodide, ['fastapi'])).toEqual([]);
    expect(gevraagd[1]).toEqual(['pydantic-core']);
  });

  it('zegt wat er mist, en haalt dat bij een volgende aanroep', async () => {
    const { pyodide } = nep({ 'pydantic-core': 2 });
    expect(await laadWheels(pyodide, ['fastapi'])).toEqual(['pydantic-core']);
    expect(await laadWheels(pyodide, ['fastapi'])).toEqual([]);
  });

  // Pyodide zelf slaat een gemiste afhankelijkheid daarna over: fastapi staat
  // als geladen te boek. Elke volgende poging eindigde in "No module named
  // 'pydantic_core'", tot de leerling de pagina herlaadde.
  it('herstelt met de echte Pyodide, ook voor een Python-project', async () => {
    const root = fileURLToPath(new URL('../../../../..', import.meta.url));
    const wheels = join(root, siteDir('ide'), 'static', 'pyodide');
    const map = mkdtempSync(join(tmpdir(), 'wheels-'));
    const zet = (welke: RegExp) => {
      for (const f of readdirSync(wheels))
        if (welke.test(f)) symlinkSync(join(wheels, f), join(map, f));
    };
    try {
      zet(/^(?!pydantic_core|numpy)/);
      const mod = await import(
        /* @vite-ignore */ pathToFileURL(join(PYODIDE_DIR, 'pyodide.mjs')).href
      );
      const pyodide = await mod.loadPyodide({
        indexURL: PYODIDE_DIR,
        packageBaseUrl: `${map}/`,
      });
      vi.spyOn(console, 'error').mockImplementation(() => {});
      expect(await laadWheels(pyodide, ['fastapi'])).toEqual(['pydantic-core']);
      expect(await laadPakketten(pyodide, ['scipy'], () => {})).toBe(false);
      zet(/^(pydantic_core|numpy)/);
      expect(await laadWheels(pyodide, ['fastapi'])).toEqual([]);
      expect(pyodide.runPython('import fastapi; fastapi.__name__')).toBe('fastapi');
      expect(await laadPakketten(pyodide, ['scipy'], () => {})).toBe(true);
    } finally {
      rmSync(map, { recursive: true });
    }
  }, 60_000);
});
