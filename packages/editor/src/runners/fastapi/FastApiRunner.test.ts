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

  it('een endpoint dat niet terugkeert, houdt de rest niet tegen', async () => {
    // Er is één Python: een stream zonder eind of een sleep van een uur hield
    // elk volgend verzoek en elke run tegen, tot de pagina herladen werd.
    const APP = `import asyncio, sys
from fastapi import FastAPI
from fastapi.responses import StreamingResponse

sys.modules["_coderius_fastapi"].TIJDGRENS = 0.3
app = FastAPI()


@app.get("/slaap")
async def slaap():
    await asyncio.sleep(3600)


@app.get("/stroom")
async def stroom():
    async def tikken():
        while True:
            yield "tik\\n"
            await asyncio.sleep(0.05)
    return StreamingResponse(tikken(), media_type="text/plain")


@app.get("/ok")
def ok():
    return "ok"
`;
    await voerUit({ 'main.py': APP });
    const slaap = await runner.stuur({ methode: 'GET', pad: '/slaap' });
    expect(slaap).toMatchObject({ status: 504, afgebroken: 0.3 });
    const stroom = await runner.stuur({ methode: 'GET', pad: '/stroom' });
    expect(stroom?.status).toBe(200);
    expect(stroom?.tekst).toMatch(/^(tik\n){2,}/);
    expect(tekst()).toContain('seconden afgebroken: dit endpoint was nog niet klaar');
    expect((await runner.stuur({ methode: 'GET', pad: '/ok' }))?.status).toBe(200);
    expect((await voerUit({ 'main.py': APP.replace('0.3', '10') })).api).not.toBeNull();
  });

  it('sys.exit() in een endpoint is een fout van dat verzoek, niet het eind van de app', async () => {
    await voerUit({
      'main.py':
        'import sys\nfrom fastapi import FastAPI\napp = FastAPI()\n\n@app.get("/weg")\ndef weg():\n    sys.exit()\n\n@app.get("/ok")\ndef ok():\n    return 1\n',
    });
    const weg = await runner.stuur({ methode: 'GET', pad: '/weg' });
    expect(weg).toMatchObject({ status: 500, fout: { tekst: 'SystemExit', regel: 7 } });
    expect((await runner.stuur({ methode: 'GET', pad: '/ok' }))?.status).toBe(200);
  });

  it('een letter buiten ASCII in de query komt heel aan', async () => {
    await voerUit({
      'main.py':
        'from fastapi import FastAPI\napp = FastAPI()\n\n@app.get("/echo/{naam}")\ndef echo(naam: str, q: str):\n    return [naam, q]\n',
    });
    const antwoord = await runner.stuur({ methode: 'GET', pad: '/echo/zoë?q=café au lait' });
    expect(JSON.parse(antwoord?.tekst ?? '')).toEqual(['zoë', 'café au lait']);
  });

  it('pickle in een endpoint vindt een klasse uit main.py, ook via sqlitedict', async () => {
    // De globals van de app zijn een module __main__ die open blijft zolang
    // de app draait; met de echte __main__ terug gaf dit een PicklingError.
    await voerUit({
      'main.py': `import pickle
from fastapi import FastAPI
from sqlitedict import SqliteDict

app = FastAPI()


class Boek:
    def __init__(self, titel):
        self.titel = titel


@app.get("/")
def home():
    kopie = pickle.loads(pickle.dumps(Boek("Oorlogswinter")))
    with SqliteDict("pickle-test.db", autocommit=True) as db:
        db["boek"] = Boek("Het achterhuis")
        return [kopie.titel, db["boek"].titel]
`,
    });
    const antwoord = await runner.stuur({ methode: 'GET', pad: '/' });
    expect(antwoord?.fout).toBeUndefined();
    expect(JSON.parse(antwoord?.tekst ?? '')).toEqual(['Oorlogswinter', 'Het achterhuis']);
  });

  it('opnieuw uitvoeren stopt eerst de oude app: shutdown, en de taken die hij startte', async () => {
    const APP = `import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI

print("module-code")


async def tik(nummer):
    while True:
        print("tik van run", nummer)
        await asyncio.sleep(0.01)


@asynccontextmanager
async def lifespan(app):
    print("startup")
    asyncio.create_task(tik(NUMMER))
    yield
    print("shutdown")


app = FastAPI(lifespan=lifespan)


@app.get("/")
async def home():
    await asyncio.sleep(0.05)
    return 1
`;
    await voerUit({ 'main.py': APP.replace('NUMMER', '1') });
    await voerUit({ 'main.py': APP.replace('NUMMER', '2') });
    // De volgorde van een server die opnieuw start.
    const regels = uitvoer.flatMap((ev) => ('text' in ev ? [ev.text.trim()] : []));
    expect(regels.slice(0, 3)).toEqual(['shutdown', 'module-code', 'startup']);
    uitvoer.length = 0;
    await runner.stuur({ methode: 'GET', pad: '/' });
    expect(tekst()).toContain('tik van run 2');
    expect(tekst()).not.toContain('tik van run 1');
  });

  it('een startup die omvalt in een ander bestand, noemt dat bestand en de regel', async () => {
    const stand = await voerUit({
      'main.py':
        'from fastapi import FastAPI\nfrom db import open_db\napp = FastAPI()\n\n@app.on_event("startup")\ndef begin():\n    open_db()\n',
      'db.py': 'def open_db():\n    x = 1\n    raise ValueError("geen database")\n',
    });
    expect(stand.api).toBeNull();
    expect(tekst()).toContain(
      '[stderr] Fout op regel 3 van db.py (in open_db)\nValueError: geen database\n',
    );
  });

  it('een shutdown die omvalt, staat in de uitvoer', async () => {
    await voerUit({
      'main.py':
        'from fastapi import FastAPI\napp = FastAPI()\n\n@app.on_event("shutdown")\ndef eind():\n    raise ValueError("kan niet sluiten")\n',
    });
    await voerUit({ 'main.py': 'from fastapi import FastAPI\napp = FastAPI()\n' });
    expect(tekst()).toMatch(/\[stderr\] Bij het stoppen: .*ValueError: kan niet sluiten/s);
  });

  it('een tweede runner telt de versie door, zodat het paneel de nieuwe run ziet', async () => {
    const eerste = await voerUit({ 'main.py': 'from fastapi import FastAPI\napp = FastAPI()\n' });
    const ander = createFastApiRunner({
      lees: async (naam) => new Uint8Array(readFileSync(join(WHEELS, naam))),
    });
    await ander.init(() => {});
    let stand: Stand | undefined;
    await ander.run({
      files: { 'main.py': 'from fastapi import FastAPI\napp = FastAPI()\n' },
      entry: 'main.py',
      emit: () => {},
      setData: (_key, value) => {
        stand = value as Stand;
      },
      signal: new AbortController().signal,
    });
    ander.dispose();
    expect(stand?.versie).toBeGreaterThan(eerste.versie);
  });

  it('een fout in een bestand dat main.py importeert, noemt dat bestand', async () => {
    // Er stond "Fout op regel 2": de regel van de import in main.py, zonder
    // het bestand waar de fout zat.
    const main = 'from fastapi import FastAPI\nfrom data import boeken\napp = FastAPI()\n';
    await voerUit({ 'main.py': main, 'data.py': 'namen = ["a"]\n\n\n\nprint(namen[5])\n' });
    expect(tekst()).toContain(
      '[stderr] Fout op regel 5 van data.py\nIndexError: list index out of range\n',
    );
    await voerUit({ 'main.py': main, 'data.py': 'boeken = ["a", "b"\n' });
    expect(tekst()).toMatch(/\[stderr\] Fout op regel 1 van data\.py\nSyntaxError: /);
    // In main.py zelf blijft het de regel in main.py.
    await voerUit({ 'main.py': 'from fastapi import FastAPI\napp = FastAPI()\nprint(x)\n' });
    expect(tekst()).toContain('[stderr] Fout op regel 3 van main.py\nNameError');
  });

  it('zegt dat een WebSocket hier niets doet', async () => {
    const stand = await voerUit({
      'main.py':
        'from fastapi import FastAPI, WebSocket\napp = FastAPI()\n\n@app.websocket("/ws")\nasync def ws(s: WebSocket):\n    await s.accept()\n\n@app.get("/")\ndef home():\n    return 1\n',
    });
    expect(stand.api?.endpoints).toHaveLength(1);
    expect(tekst()).toContain('[system] WebSockets werken niet in de online editor: /ws');
  });
});
