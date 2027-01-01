import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setPyodideLoader } from '@coderius/python-runner/PyodideProvider';
import { PYODIDE_DIR } from '@coderius/python-runner/pyodide-in-node';
import type { Fout } from '@coderius/shared/components/FoutMelding';
import { siteDir } from '@coderius/shared/sites';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { OutputEvent, RunContext } from '../types';
import { type FastApiRunner, createFastApiRunner } from './FastApiRunner';

// Een lus die nooit stopt, bevroor het tabblad van de browser. Met de echte
// Pyodide, en met een grens van een halve seconde in plaats van tien.

const ROOT = fileURLToPath(new URL('../../../../..', import.meta.url));
const WHEELS = join(ROOT, siteDir('ide'), 'static', 'pyodide');
const APP =
  'from fastapi import FastAPI\nfrom fastapi.responses import StreamingResponse\napp = FastAPI()\n';

let runner: FastApiRunner;
let uitvoer: OutputEvent[] = [];
let fout: Fout | null = null;
const tekst = () => uitvoer.map((ev) => ('text' in ev ? ev.text : '')).join('');
const ctx = (files: Record<string, string>, entry = 'main.py'): RunContext => {
  uitvoer = [];
  fout = null;
  return {
    files,
    entry,
    emit: (ev) => uitvoer.push(ev),
    setData: () => {},
    meldFout: (f) => {
      fout = f;
    },
    signal: new AbortController().signal,
  };
};
const get = (pad: string) => runner.stuur({ methode: 'GET', pad, headers: [] });

const stappen: string[] = [];
beforeAll(async () => {
  setPyodideLoader(async () => {
    const mod = await import(
      /* @vite-ignore */ pathToFileURL(join(PYODIDE_DIR, 'pyodide.mjs')).href
    );
    return mod.loadPyodide({ indexURL: PYODIDE_DIR, packageBaseUrl: `${WHEELS}/` });
  });
  runner = createFastApiRunner({
    lees: async (naam) => new Uint8Array(readFileSync(join(WHEELS, naam))),
    grenzen: { app: 500, script: 500 },
  });
  // Zoals de editor: alvast laden, en tijdens het laden een klik op Uitvoeren.
  const vooraf = runner.init(() => {});
  await runner.init((stand, detail) => stappen.push(detail ? `${stand}: ${detail}` : stand));
  await vooraf;
}, 120_000);
afterAll(() => {
  runner.dispose();
  setPyodideLoader(null);
});

describe('alvast laden', () => {
  it('een klik tijdens het laden ziet hoever het is, en laadt niet nog eens', () => {
    expect(stappen).toEqual(['loading: Python laden…', 'loading: FastAPI laden…', 'ready']);
  });
});

describe('een lus die nooit stopt', () => {
  it('in main.py: een fout op de regel van de lus, en de volgende run werkt', async () => {
    await runner.run(ctx({ 'main.py': `${APP}while True:\n    pass\n` }));
    expect(tekst()).toMatch(/Afgebroken: je code rekende 0\.5 seconden achter elkaar door/);
    expect(fout?.regel).toBeGreaterThanOrEqual(4);
    await runner.run(ctx({ 'main.py': `${APP}@app.get("/")\ndef a():\n    return 1\n` }));
    expect((await get('/'))?.tekst).toBe('1');
  });

  it('in een endpoint, een stream en een bestand ernaast: 500 en de app draait door', async () => {
    const files = {
      'main.py': `${APP}import tellen
@app.get("/")
def goed():
    return 1
@app.get("/lus")
def lus():
    while True:
        try:
            int("a")
        except:
            pass
@app.get("/binnen")
def lus_binnen():
    while True:
        try:
            for i in range(1000):
                x = i
        except:
            pass
@app.get("/async")
async def lus2():
    while True:
        pass
@app.get("/bestand")
def lus3():
    tellen.eindeloos()
@app.get("/stream")
def lus4():
    def stukken():
        while True:
            pass
        yield "x"
    return StreamingResponse(stukken())
`,
      'tellen.py': 'def eindeloos():\n    n = 0\n    while True:\n        n += 1\n',
    };
    await runner.run(ctx(files));
    for (const pad of ['/lus', '/binnen', '/async', '/bestand', '/stream']) {
      const antwoord = await get(pad);
      expect(antwoord?.fout?.tekst, pad).toMatch(/^Afgebroken: /);
      expect((await get('/'))?.tekst, pad).toBe('1');
    }
    expect((await get('/lus'))?.status).toBe(500);
    expect((await get('/bestand'))?.fout?.bestand).toBe('tellen.py');
  }, 40_000);

  it('in een script naast de app: het script stopt, de app niet', async () => {
    const files = {
      'main.py': `${APP}@app.get("/")\ndef a():\n    return 1\n`,
      'bezoeker.py':
        'import httpx\nprint(httpx.get("http://127.0.0.1:8000/").text)\nwhile True:\n    pass\n',
    };
    await runner.run(ctx(files));
    await runner.runFile?.(ctx(files, 'bezoeker.py'));
    expect(tekst()).toMatch(/GET \/ → 200[\s\S]*Afgebroken: /);
    expect(fout?.bestand).toBe('bezoeker.py');
    expect((await get('/'))?.status).toBe(200);
  });

  it('telt niet mee hoe lang de leerling over input() doet', async () => {
    // Zonder JSPI (Safari, Firefox) vraagt input() het met prompt(), en die
    // houdt alles tegen tot de leerling antwoordt.
    const venster = globalThis as unknown as { window?: { prompt(): string } };
    const eerst = venster.window;
    venster.window = {
      prompt: () => {
        const eind = performance.now() + 900;
        while (performance.now() < eind);
        return 'Sam';
      },
    };
    try {
      const files = {
        'main.py': `${APP}@app.get("/")\ndef a():\n    return 1\n`,
        'vraag.py':
          'naam = input("Naam? ")\nfor i in range(200000):\n    pass\nprint("Hoi", naam)\n',
      };
      await runner.run(ctx(files));
      await runner.runFile?.(ctx(files, 'vraag.py'));
      expect(tekst()).toContain('Hoi Sam');
      expect(tekst()).not.toContain('Afgebroken');
    } finally {
      venster.window = eerst;
    }
  });

  it('telt alleen wat achter elkaar rekent: korte stukken samen mogen langer duren', async () => {
    await runner.run(
      ctx({
        'main.py': `${APP}import asyncio, time
@app.get("/")
async def werk():
    for i in range(5):
        eind = time.perf_counter() + 0.2
        while time.perf_counter() < eind:
            pass
        await asyncio.sleep(0)
    return "klaar"
`,
      }),
    );
    expect((await get('/'))?.tekst).toBe('"klaar"');
  });
});
