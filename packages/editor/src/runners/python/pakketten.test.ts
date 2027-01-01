import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PYODIDE_DIR } from '@coderius/python-runner/pyodide-in-node';
import { siteDir } from '@coderius/shared/sites';
import { describe, expect, it } from 'vitest';
import { PAKKETTEN_PYTHON, ZONDER_WAARSCHUWING, laadPakketten, teLaden } from './pakketten';

// Shopping van CS50 AI importeert sklearn. De Python-runner laadde geen
// pakketten, dus de eerste run gaf "No module named 'sklearn'", terwijl de
// leerling niets fout deed.

describe('teLaden', () => {
  it('vindt sklearn in een from-import, ook in een ander bestand dan het startbestand', () => {
    expect(
      teLaden({
        'main.py': 'import hulp\n',
        'hulp.py': 'from sklearn.neighbors import KNeighborsClassifier\n',
      }),
    ).toEqual(['sklearn']);
  });

  it('leest import a, b as c, en ingesprongen imports', () => {
    expect(
      teLaden({ 'main.py': 'import csv, numpy as np\ndef f():\n    import scipy.stats\n' }),
    ).toEqual(['numpy', 'scipy']);
  });

  it('laat een gewoon project en commentaar met rust', () => {
    expect(
      teLaden({ 'main.py': 'import random\n# import sklearn\nprint("import numpy")\n' }),
    ).toEqual([]);
  });

  it('kijkt alleen naar .py-bestanden', () => {
    expect(teLaden({ 'main.py': 'print(1)\n', 'uitleg.txt': 'import sklearn\n' })).toEqual([]);
  });
});

function nep(opties: { geladen?: string[]; kapot?: string[] } = {}) {
  const geladen: string[][] = [];
  const gedraaid: string[] = [];
  return {
    geladen,
    gedraaid,
    pyodide: {
      loadedPackages: Object.fromEntries(
        (opties.geladen ?? []).map((p) => [p, 'default channel']),
      ) as Record<string, string>,
      async loadPackage(namen: string[]) {
        geladen.push(namen);
        // Zoals Pyodide: wat aankwam, staat daarna als geladen te boek.
        for (const naam of namen) this.loadedPackages[naam] = 'default channel';
      },
      runPython(code: string) {
        gedraaid.push(code);
        if (code === ZONDER_WAARSCHUWING) return;
        const naam = /^__import__\('(\w+)'\)$/.exec(code)?.[1];
        if (!naam) throw new Error(`onverwachte code: ${code}`);
        if (opties.kapot?.includes(naam)) throw new Error(`No module named '${naam}'`);
      },
    },
  };
}

describe('laadPakketten', () => {
  it('laadt scikit-learn de eerste keer, en zegt dat het even duurt', async () => {
    const { pyodide, geladen } = nep();
    const meldingen: string[] = [];
    expect(await laadPakketten(pyodide, ['sklearn'], (t) => meldingen.push(t))).toBe(true);
    expect(geladen).toEqual([['scikit-learn']]);
    expect(meldingen.join('')).toContain('scikit-learn laden');
  });

  it('zet de waarschuwing van threadpoolctl uit, alleen met scikit-learn', async () => {
    const met = nep();
    await laadPakketten(met.pyodide, ['sklearn'], () => {});
    expect(met.gedraaid.at(-1)).toBe(ZONDER_WAARSCHUWING);
    const zonder = nep();
    await laadPakketten(zonder.pyodide, ['numpy'], () => {});
    expect(zonder.gedraaid).not.toContain(ZONDER_WAARSCHUWING);
  });

  it('zegt niets als het pakket er al is', async () => {
    const { pyodide, geladen } = nep({ geladen: ['scikit-learn'] });
    const meldingen: string[] = [];
    expect(await laadPakketten(pyodide, ['sklearn'], (t) => meldingen.push(t))).toBe(true);
    expect(geladen).toEqual([]);
    expect(meldingen).toEqual([]);
  });

  it('doet niets zonder pakketten', async () => {
    const { pyodide, geladen } = nep();
    expect(await laadPakketten(pyodide, [], () => {})).toBe(true);
    expect(geladen).toEqual([]);
  });

  it('een wheel die niet aankomt, geeft een melding over het netwerk en geen run', async () => {
    // loadPackage gooit dan niet; zonder controle kwam ModuleNotFoundError.
    const { pyodide } = nep({ kapot: ['sklearn'] });
    const meldingen: string[] = [];
    expect(await laadPakketten(pyodide, ['sklearn'], (t) => meldingen.push(t))).toBe(false);
    expect(meldingen.at(-1)).toMatch(/scikit-learn kon niet geladen worden.*netwerk/);
  });
});

describe('de wheels in de IDE', () => {
  it('haal:wheels haalt elk pakket dat de runner laadt, met wat het nodig heeft', () => {
    const root = fileURLToPath(new URL('../../../../..', import.meta.url));
    const pkg = JSON.parse(readFileSync(join(root, siteDir('ide'), 'package.json'), 'utf8'));
    const lock = JSON.parse(readFileSync(join(PYODIDE_DIR, 'pyodide-lock.json'), 'utf8'))
      .packages as Record<string, { depends: string[] }>;
    const keten = new Set<string>();
    const voegToe = (naam: string) => {
      if (keten.has(naam)) return;
      keten.add(naam);
      for (const dep of lock[naam]?.depends ?? []) voegToe(dep);
    };
    for (const naam of (pkg.scripts['haal:wheels'] as string).split(/\s+/).slice(2)) voegToe(naam);
    for (const pakket of Object.values(PAKKETTEN_PYTHON)) expect(keten, pakket).toContain(pakket);
  });
});
