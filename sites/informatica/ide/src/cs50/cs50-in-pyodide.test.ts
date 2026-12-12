import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { laadPakketten, teLaden } from '@coderius/editor/runners/python/pakketten';
import {
  PROJECTMAP,
  RESET_USER_MODULES,
  schrijfProject,
} from '@coderius/editor/runners/python/project';
import { PYODIDE_DIR } from '@coderius/python-runner/pyodide-in-node';
import { beforeAll, describe, expect, it } from 'vitest';

// PageRank en Shopping van CS50 AI zoals een leerling ze in de IDE maakt: de
// bestanden uit static/cs50/ van de IDE, geschreven en geladen zoals de
// Python-runner dat doet, met de echte Pyodide en de wheels van de IDE. De
// startcode moet omvallen op de TODO van CS50, niet eerder op een bestand of
// pakket dat ontbreekt. Met een korte eigen uitwerking (alleen hier, nooit
// op de site) draait het hele programma.
//
// Shopping heeft de wheels van scikit-learn nodig; na een upgrade van Pyodide
// is deze test rood tot de workflow pyodide-wheels ze heeft gecommit.

// Binnen de IDE zelf, zonder pad naar een andere site: CI draait een test die
// een andere site leest bij elke wijziging die geen code is (LEEST_ANDERE_SITES
// in wijzigingen.js), en deze kost door scikit-learn tien seconden.
const IDE = fileURLToPath(new URL('../..', import.meta.url));
const WHEELS = join(IDE, 'static', 'pyodide');
const bestanden = JSON.parse(readFileSync(join(IDE, 'src', 'cs50', 'bestanden.json'), 'utf8')) as {
  pad: string;
}[];

function project(naam: string): Record<string, string> {
  return Object.fromEntries(
    bestanden
      .filter((b) => b.pad.startsWith(`${naam}/`))
      .map((b) => [
        b.pad.slice(naam.length + 1),
        readFileSync(join(IDE, 'static', 'cs50', b.pad), 'utf8'),
      ]),
  );
}

// biome-ignore lint/suspicious/noExplicitAny: Pyodide levert geen TypeScript-types.
let pyodide: any;
let uitvoer: string[] = [];
let fouten: string[] = [];

beforeAll(async () => {
  const mod = await import(/* @vite-ignore */ pathToFileURL(join(PYODIDE_DIR, 'pyodide.mjs')).href);
  pyodide = await mod.loadPyodide({
    indexURL: PYODIDE_DIR,
    packageBaseUrl: `${WHEELS}/`,
    stdout: (regel: string) => uitvoer.push(regel),
    stderr: (regel: string) => fouten.push(regel),
  });
}, 120_000);

/** Zoals PythonRunner.run: bestanden, pakketten, dan het startbestand als __main__. */
async function draai(files: Record<string, string>, entry: string, erna = ''): Promise<string> {
  uitvoer = [];
  schrijfProject(pyodide, files, entry, []);
  pyodide.runPython(RESET_USER_MODULES);
  const meldingen: string[] = [];
  const gelukt = await laadPakketten(pyodide, teLaden(files), (t) => meldingen.push(t));
  if (!gelukt) throw new Error(meldingen.join(''));
  const ruimte = pyodide.runPython('dict(__name__="__main__")');
  try {
    await pyodide.runPythonAsync(files[entry] + erna, { globals: ruimte });
    return uitvoer.join('\n');
  } finally {
    ruimte.destroy();
  }
}

/** Het startbestand als module, met de functies van de leerling vervangen, en dan main(). */
async function draaiUitgewerkt(files: Record<string, string>, module: string, uitwerking: string) {
  uitvoer = [];
  fouten = [];
  schrijfProject(pyodide, { ...files, 'proef.py': '' }, 'proef.py', []);
  pyodide.runPython(RESET_USER_MODULES);
  const meldingen: string[] = [];
  if (!(await laadPakketten(pyodide, teLaden(files), (t) => meldingen.push(t)))) {
    throw new Error(meldingen.join(''));
  }
  const ruimte = pyodide.runPython('dict()');
  try {
    await pyodide.runPythonAsync(
      `import sys\nsys.argv = [""]\nimport ${module}\n${uitwerking}\n${module}.main()\n`,
      { globals: ruimte },
    );
    return uitvoer.join('\n');
  } finally {
    ruimte.destroy();
  }
}

describe('PageRank van CS50 in de IDE', () => {
  const files = project('pagerank');

  it('de startcode leest corpus0 zonder argument, en valt om op de TODO', async () => {
    await expect(draai(files, 'pagerank.py')).rejects.toThrow('NotImplementedError');
    // crawl() van CS50 deed zijn werk al: de map staat er.
    expect(
      pyodide.runPython(`import os; sorted(os.listdir("${PROJECTMAP}/corpus0"))`).toJs(),
    ).toEqual(['1.html', '2.html', '3.html', '4.html']);
  });

  it('met de functies ingevuld geeft corpus0 de ranks uit de opdracht van CS50', async () => {
    const uit = await draaiUitgewerkt(
      files,
      'pagerank',
      `
import random
def transition_model(corpus, page, d):
    n = len(corpus)
    links = corpus[page] or set(corpus)
    return {p: (1 - d) / n + (d / len(links) if p in links else 0) for p in corpus}
def sample_pagerank(corpus, d, n):
    random.seed(1)
    tel = {p: 0 for p in corpus}
    pagina = random.choice(list(corpus))
    for _ in range(n):
        tel[pagina] += 1
        model = transition_model(corpus, pagina, d)
        pagina = random.choices(list(model), weights=model.values())[0]
    return {p: tel[p] / n for p in corpus}
def iterate_pagerank(corpus, d):
    n = len(corpus)
    rank = {p: 1 / n for p in corpus}
    while True:
        nieuw = {}
        for p in corpus:
            som = sum(rank[i] / (len(corpus[i]) or n) for i in corpus if p in corpus[i] or not corpus[i])
            nieuw[p] = (1 - d) / n + d * som
        if all(abs(nieuw[p] - rank[p]) < 0.0001 for p in corpus):
            return nieuw
        rank = nieuw
pagerank.transition_model = transition_model
pagerank.sample_pagerank = sample_pagerank
pagerank.iterate_pagerank = iterate_pagerank
`,
    );
    const iteratie = uit.split('PageRank Results from Iteration')[1] ?? '';
    // De uitkomst die CS50 in de opdracht voor corpus0 noemt, op een duizendste.
    const verwacht = { '1.html': 0.2202, '2.html': 0.4289, '3.html': 0.2202, '4.html': 0.1307 };
    for (const [pagina, rank] of Object.entries(verwacht)) {
      const gevonden = Number(
        new RegExp(`${pagina.replace('.', '\\.')}: ([\\d.]+)`).exec(iteratie)?.[1],
      );
      expect(Math.abs(gevonden - rank), pagina).toBeLessThan(0.001);
    }
  }, 60_000);
});

describe('Shopping van CS50 in de IDE', () => {
  const files = project('shopping');

  it('de IDE serveert de wheels van scikit-learn', () => {
    const lock = JSON.parse(readFileSync(join(PYODIDE_DIR, 'pyodide-lock.json'), 'utf8')).packages;
    for (const naam of ['scikit-learn', 'scipy', 'numpy', 'joblib', 'threadpoolctl']) {
      expect(existsSync(join(WHEELS, lock[naam].file_name)), naam).toBe(true);
    }
  });

  it('de startcode laadt scikit-learn en shopping.csv, en valt om op de TODO', async () => {
    await expect(draai(files, 'shopping.py')).rejects.toThrow('NotImplementedError');
  }, 120_000);

  it('met de functies ingevuld leert hij van shopping.csv en print de uitslag', async () => {
    const uit = await draaiUitgewerkt(
      files,
      'shopping',
      `
import csv
from sklearn.neighbors import KNeighborsClassifier
MAANDEN = ["Jan", "Feb", "Mar", "Apr", "May", "June", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
def load_data(naam):
    kenmerken, labels = [], []
    with open(naam) as f:
        for rij in csv.DictReader(f):
            waarden = list(rij.values())
            rij_uit = []
            for i, w in enumerate(waarden[:17]):
                if i == 10:
                    rij_uit.append(MAANDEN.index(w))
                elif i == 15:
                    rij_uit.append(1 if w == "Returning_Visitor" else 0)
                elif i == 16:
                    rij_uit.append(1 if w == "TRUE" else 0)
                else:
                    rij_uit.append(float(w))
            kenmerken.append(rij_uit)
            labels.append(1 if waarden[17] == "TRUE" else 0)
    return kenmerken, labels
def train_model(x, y):
    return KNeighborsClassifier(n_neighbors=1).fit(x, y)
def evaluate(echt, voorspeld):
    pos = [v for e, v in zip(echt, voorspeld) if e == 1]
    neg = [v for e, v in zip(echt, voorspeld) if e == 0]
    return sum(pos) / len(pos), neg.count(0) / len(neg)
shopping.load_data = load_data
shopping.train_model = train_model
shopping.evaluate = evaluate
`,
    );
    expect(uit).toMatch(
      /Correct: \d+\nIncorrect: \d+\nTrue Positive Rate: \d+\.\d\d%\nTrue Negative Rate: \d+\.\d\d%/,
    );
    const [goed, fout] = [/Correct: (\d+)/, /Incorrect: (\d+)/].map((r) =>
      Number(r.exec(uit)?.[1]),
    );
    // 40 procent van de 12330 bezoeken is de toets.
    expect(goed + fout).toBe(4932);
    // threadpoolctl (onder scikit-learn) gaf in de uitvoer van de leerling
    // "RuntimeWarning: JsProxy.as_object_map() is deprecated", bij elke
    // eerste training. Die waarschuwing is niet voor hem.
    expect(fouten.join('\n')).not.toContain('as_object_map');
  }, 180_000);
});
