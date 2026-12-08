import { readFileSync } from 'node:fs';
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

let laatste: Record<string, string> = {};

async function voerUit(files: Record<string, string>, entry = 'main.py'): Promise<Stand> {
  laatste = files;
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
  runner = createFastApiRunner({
    lees: async (naam) => new Uint8Array(readFileSync(join(WHEELS, naam))),
  });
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

  it('het gastenboek van de cursus werkt: Form, sqlitedict en een redirect', async () => {
    // Form vraagt python-multipart, dat niet in Pyodide zit; sqlitedict zet
    // zijn database in een eigen thread, en die zijn er in de browser niet.
    // Beide komen van PyPI (pyodide-pypi.json van de IDE), en sqlitedict
    // krijgt een verbinding zonder thread (server.ts).
    const stand = await voerUit({
      'main.py': `from fastapi import FastAPI, Form
from fastapi.responses import RedirectResponse
from sqlitedict import SqliteDict

app = FastAPI()


@app.post("/bericht")
async def nieuw_bericht(naam: str = Form(), tekst: str = Form()):
    with SqliteDict("gastenboek-test.db") as db:
        db[str(len(db) + 1)] = {"naam": naam, "tekst": tekst}
        db.commit()
    return RedirectResponse("/", status_code=303)


@app.get("/")
async def berichten():
    with SqliteDict("gastenboek-test.db") as db:
        return dict(db)
`,
    });
    expect(tekst()).not.toContain('[stderr]');
    expect(stand.api?.endpoints[0]).toMatchObject({
      methode: 'POST',
      pad: '/bericht',
      bodySoort: 'formulier',
      body: 'naam=tekst\ntekst=tekst',
    });
    const gestuurd = await runner.stuur({
      methode: 'POST',
      pad: '/bericht',
      headers: [['content-type', 'application/x-www-form-urlencoded']],
      body: 'naam=Sam&tekst=Hallo+daar%21',
    });
    expect(gestuurd?.status).toBe(303);
    expect(gestuurd?.headers).toContainEqual(['location', '/']);
    const alles = await runner.stuur({ methode: 'GET', pad: '/' });
    expect(JSON.parse(alles?.tekst ?? '')).toEqual({ '1': { naam: 'Sam', tekst: 'Hallo daar!' } });

    // De database is een bestand: hij overleeft het opnieuw starten van de
    // server, anders dan een variabele.
    const opnieuw = await voerUit(laatste);
    expect(opnieuw.api).not.toBeNull();
    const na = await runner.stuur({ methode: 'GET', pad: '/' });
    expect(Object.keys(JSON.parse(na?.tekst ?? ''))).toEqual(['1']);
  });

  it('sqlitedict doet wat het pakket doet, met en zonder autocommit', async () => {
    await voerUit({
      'main.py': `from fastapi import FastAPI
from sqlitedict import SqliteDict

app = FastAPI()

db = SqliteDict("proef-test.db", autocommit=True)
db.clear()
db["a"] = [1, 2]
db["b"] = {"naam": "é"}
del db["a"]
print(sorted(db.keys()), "b" in db, len(db), db["b"])
db.close()

zonder = SqliteDict("proef-test.db")
zonder["weg"] = 1
zonder.close()
with SqliteDict("proef-test.db") as opnieuw:
    print(sorted(opnieuw.keys()))
with SqliteDict("proef-test.db", tablename="scores") as scores:
    scores["x"] = 1
    scores.commit()
print(sorted(SqliteDict.get_tablenames("proef-test.db")))
`,
    });
    expect(tekst()).toContain("[stdout] ['b'] True 1 {'naam': 'é'}\n");
    // Zonder commit en zonder autocommit is een wijziging weg, zoals bij het pakket.
    expect(tekst()).toContain("[stdout] ['b']\n[stdout] ['scores', 'unnamed']\n");
    expect(tekst()).not.toContain('[stderr]');
  });

  it('een upload start, al kan het paneel geen bestand sturen', async () => {
    const stand = await voerUit({
      'main.py':
        'from fastapi import FastAPI, UploadFile\napp = FastAPI()\n\n@app.post("/")\nasync def nieuw(foto: UploadFile):\n    return foto.filename\n',
    });
    expect(stand.api?.endpoints[0].bodySoort).toBe('bestand');
  });

  it('een pakket dat er niet is, zegt dat installeren hier niet kan', async () => {
    const stand = await voerUit({ 'main.py': 'import requests\n' });
    expect(stand.api).toBeNull();
    expect(tekst()).toMatch(/\[system\] De online editor kent geen pakket requests/);
  });
});
