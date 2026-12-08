import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setPyodideLoader } from '@coderius/python-runner/PyodideProvider';
import { PYODIDE_DIR } from '@coderius/python-runner/pyodide-in-node';
import { siteDir } from '@coderius/shared/sites';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES } from '../../vfs/templates';
import type { OutputEvent } from '../types';
import { type FastApiRunner, GEEN_APP, createFastApiRunner } from './FastApiRunner';
import type { Stand } from './Paneel';

// De hele runner met de echte Pyodide en de wheels van de IDE: Uitvoeren op
// het startproject, en dan verzoeken zoals het paneel ze stuurt. Het
// startproject is het eerste wat een leerling van FastAPI ziet in de editor;
// een endpoint dat daar niet antwoordt, is een kapotte eerste indruk.

const ROOT = fileURLToPath(new URL('../../../../..', import.meta.url));
const WHEELS = join(ROOT, siteDir('ide'), 'static', 'pyodide');

let runner: FastApiRunner;
const uitvoer: OutputEvent[] = [];
const data: Record<string, unknown> = {};

const tekst = () =>
  uitvoer.map((ev) => ('text' in ev ? `[${ev.kind}] ${ev.text}` : `[${ev.kind}]`)).join('');

async function voerUit(files: Record<string, string>, entry = 'main.py'): Promise<Stand> {
  uitvoer.length = 0;
  await runner.run({
    files,
    entry,
    emit: (ev) => uitvoer.push(ev),
    setData: (key, value) => {
      data[key] = value;
    },
    signal: new AbortController().signal,
  });
  return data.fastapi as Stand;
}

beforeAll(async () => {
  setPyodideLoader(async () => {
    const mod = await import(
      /* @vite-ignore */ pathToFileURL(join(PYODIDE_DIR, 'pyodide.mjs')).href
    );
    return mod.loadPyodide({ indexURL: PYODIDE_DIR, packageBaseUrl: `${WHEELS}/` });
  });
  runner = createFastApiRunner();
  await runner.init(() => {});
}, 120_000);

afterAll(() => {
  runner.dispose();
  // Andere tests in dit proces laden hun eigen Pyodide.
  setPyodideLoader(null);
});

describe('de runner van FastAPI', () => {
  const startproject = BUILTIN_TEMPLATES.find((t) => t.runnerId === 'fastapi');

  it('noemt zijn paneel API en kan niet gestopt worden', () => {
    expect(runner.previewLabel).toBe('API');
    expect(runner.capabilities).toEqual({
      stop: false,
      preview: true,
      connect: false,
      autoRun: false,
    });
  });

  it('het startproject start, met zijn vier endpoints', async () => {
    expect(startproject).toBeDefined();
    const stand = await voerUit(startproject?.files ?? {});
    expect(stand.melding).toBeNull();
    expect(stand.api?.naam).toBe('app');
    expect(stand.api?.endpoints.map((e) => `${e.methode} ${e.pad}`)).toEqual([
      'GET /',
      'GET /boeken',
      'POST /boeken',
      'GET /boeken/{nummer}',
    ]);
    expect(tekst()).toContain('[system] Je app draait.');
  });

  it('elk endpoint van het startproject antwoordt, en een verzoek staat in de uitvoer', async () => {
    await voerUit(startproject?.files ?? {});
    uitvoer.length = 0;
    expect((await runner.stuur({ methode: 'GET', pad: '/' }))?.status).toBe(200);
    const gelezen = await runner.stuur({ methode: 'GET', pad: '/boeken?gelezen=true' });
    expect(Object.keys(JSON.parse(gelezen?.tekst ?? '{}'))).toEqual(['1']);
    const nieuw = await runner.stuur({
      methode: 'POST',
      pad: '/boeken',
      headers: [['content-type', 'application/json']],
      // De body die het paneel voor dit endpoint klaarzet.
      body: (data.fastapi as Stand).api?.endpoints[2].body ?? '',
    });
    expect(nieuw?.status).toBe(201);
    expect((await runner.stuur({ methode: 'GET', pad: '/boeken/3' }))?.status).toBe(200);
    expect((await runner.stuur({ methode: 'GET', pad: '/boeken/9' }))?.status).toBe(404);
    expect(tekst()).toContain('[system] GET / → 200 OK\n');
    expect(tekst()).toContain('[system] POST /boeken → 201 Created\n');
    expect(tekst()).toContain('[system] GET /boeken/9 → 404 Not Found\n');
  });

  it('opnieuw uitvoeren is de server opnieuw starten', async () => {
    const eerste = await voerUit(startproject?.files ?? {});
    await runner.stuur({
      methode: 'POST',
      pad: '/boeken',
      headers: [['content-type', 'application/json']],
      body: '{"titel": "Nieuw"}',
    });
    const tweede = await voerUit(startproject?.files ?? {});
    expect(tweede.versie).toBeGreaterThan(eerste.versie);
    expect((await runner.stuur({ methode: 'GET', pad: '/boeken/3' }))?.status).toBe(404);
  });

  it('een print in een endpoint komt in de uitvoer, vóór de regel van het verzoek', async () => {
    await voerUit({
      'main.py':
        'from fastapi import FastAPI\napp = FastAPI()\n\n@app.get("/")\ndef home():\n    print("hier")\n    return 1\n',
    });
    uitvoer.length = 0;
    await runner.stuur({ methode: 'GET', pad: '/' });
    expect(tekst()).toBe('[stdout] hier\n[system] GET / → 200 OK\n');
  });

  it('een fout in een endpoint noemt de regel, ook in een ander bestand', async () => {
    await voerUit({
      'main.py':
        'from fastapi import FastAPI\nfrom reken import deel\napp = FastAPI()\n\n@app.get("/")\ndef home():\n    return deel(1, 0)\n',
      'reken.py': 'def deel(a, b):\n    return a / b\n',
    });
    uitvoer.length = 0;
    expect((await runner.stuur({ methode: 'GET', pad: '/' }))?.status).toBe(500);
    expect(tekst()).toContain(
      '[stderr] Fout op regel 2 van reken.py (in deel)\nZeroDivisionError: division by zero\n',
    );
  });

  it('zonder app zegt de runner wat er ontbreekt', async () => {
    const stand = await voerUit({ 'main.py': 'print("hallo")\n' });
    expect(stand.api).toBeNull();
    expect(stand.melding).toBe(GEEN_APP);
    expect(tekst()).toBe(`[stdout] hallo\n[stderr] ${GEEN_APP}\n`);
    expect(await runner.stuur({ methode: 'GET', pad: '/' })).toBeNull();
  });

  it('een fout in het startbestand start de app niet, en de vorige is weg', async () => {
    await voerUit(startproject?.files ?? {});
    const stand = await voerUit({ 'main.py': 'from fastapi import FastAPI\napp = FastAPI(\n' });
    expect(stand.api).toBeNull();
    expect(tekst()).toContain('[stderr] ');
    // De oude app mag niet blijven antwoorden op code die er niet meer staat.
    expect(await runner.stuur({ methode: 'GET', pad: '/' })).toBeNull();
  });

  it('Form zegt dat het pakket er in de browser niet is, niet alleen "pip install"', async () => {
    const stand = await voerUit({
      'main.py':
        'from fastapi import FastAPI, Form\napp = FastAPI()\n\n@app.post("/")\ndef nieuw(naam: str = Form(...)):\n    return naam\n',
    });
    expect(stand.api).toBeNull();
    expect(tekst()).toMatch(
      /\[system\] Form\(\.\.\.\) en UploadFile werken niet in de online editor/,
    );
  });
});
