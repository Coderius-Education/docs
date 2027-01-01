import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getPyodide, setPyodideLoader } from '@coderius/python-runner/PyodideProvider';
import { PYODIDE_DIR } from '@coderius/python-runner/pyodide-in-node';
import type { Fout as FoutMelding } from '@coderius/shared/components/FoutMelding';
import { siteDir } from '@coderius/shared/sites';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES } from '../../vfs/templates';
import type { OutputEvent } from '../types';
import { type FastApiRunner, GEEN_APP, createFastApiRunner } from './FastApiRunner';
import type { Stand } from './Paneel';
import { GEEN_APP_VOOR_SCRIPT } from './bezoeker';

// De hele runner met de echte Pyodide en de wheels van de IDE: Uitvoeren op
// het startproject, en dan verzoeken zoals het paneel ze stuurt. Het
// startproject is het eerste wat een leerling van FastAPI ziet in de editor;
// een endpoint dat daar niet antwoordt, is een kapotte eerste indruk.

const ROOT = fileURLToPath(new URL('../../../../..', import.meta.url));
const WHEELS = join(ROOT, siteDir('ide'), 'static', 'pyodide');

let runner: FastApiRunner;
const uitvoer: OutputEvent[] = [];
const data: Record<string, unknown> = {};
// Wat de runner boven de editor zet (ctx.meldFout).
const meldingen: (FoutMelding | null)[] = [];

const tekst = () =>
  uitvoer.map((ev) => ('text' in ev ? `[${ev.kind}] ${ev.text}` : `[${ev.kind}]`)).join('');

let laatste: Record<string, string> = {};

/** Python in dezelfde Pyodide als de runner, voor wat alleen de brug doet. */
const runnerPython = async (code: string): Promise<unknown> =>
  // biome-ignore lint/suspicious/noExplicitAny: Pyodide levert hier geen types.
  ((await getPyodide()) as any).runPythonAsync(code);

const KLEINE_APP =
  'from fastapi import FastAPI\napp = FastAPI()\n\n@app.get("/")\ndef home():\n    return 1\n';

async function voerUit(files: Record<string, string>, entry = 'main.py'): Promise<Stand> {
  laatste = files;
  uitvoer.length = 0;
  meldingen.length = 0;
  await runner.run({
    files,
    entry,
    emit: (ev) => uitvoer.push(ev),
    meldFout: (f) => meldingen.push(f),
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

  it('noemt zijn paneel API, en heeft geen Stop tijdens Uitvoeren', () => {
    // Stop deed tijdens Uitvoeren niets: alleen een script luistert ernaar.
    // De knop staat er zolang een script draait (RunControls, naast.bezig).
    expect(runner.previewLabel).toBe('API');
    expect(runner.capabilities).toEqual({
      stop: false,
      preview: true,
      connect: false,
      autoRun: false,
    });
  });

  it('zegt het paneel als de app zijn handleiding uitzette', async () => {
    const uit = await voerUit({
      'main.py':
        'from fastapi import FastAPI\napp = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)\n\n@app.get("/")\ndef home():\n    return 1\n',
    });
    expect(uit.api?.verborgen).toBe(true);
    const gewoon = await voerUit({ 'main.py': KLEINE_APP });
    expect(gewoon.api?.verborgen).toBeUndefined();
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
    // En boven de editor, zoals in de oefenvelden van python.
    expect(meldingen.at(-1)).toEqual({
      tekst: 'ZeroDivisionError: division by zero',
      soort: 'ZeroDivisionError',
      regel: 2,
      bestand: 'reken.py',
    });
  });

  it('een fout bij het starten staat boven de editor, met de regel in main.py', async () => {
    await voerUit({ 'main.py': 'from fastapi import FastAPI\nprint(leeftijd)\napp = FastAPI()\n' });
    expect(meldingen).toEqual([
      {
        tekst: "NameError: name 'leeftijd' is not defined",
        soort: 'NameError',
        regel: 2,
        bestand: 'main.py',
      },
    ]);
  });

  it('zonder app zegt de runner wat er ontbreekt', async () => {
    const stand = await voerUit({ 'main.py': 'print("hallo")\n' });
    expect(stand.api).toBeNull();
    expect(stand.melding).toBe(GEEN_APP);
    // Een los script is geen fout: de melding is niet rood.
    expect(tekst()).toBe(
      '[stdout] hallo\n[system] Je programma is klaar. In main.py staat geen FastAPI-app (app = FastAPI()), dus het paneel API blijft leeg.\n',
    );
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

  // ---- de tweede review ----

  const GRENS = 'import sys\nsys.modules["_coderius_fastapi"].TIJDGRENS = 0.4\n';
  const GEWOON = 'import sys\nsys.modules["_coderius_fastapi"].TIJDGRENS = 10\n';
  const OK =
    'from fastapi import FastAPI\napp = FastAPI()\n\n@app.get("/ok")\ndef ok():\n    return "ok"\n';

  it('een startup die niet eindigt, houdt Uitvoeren niet voorgoed vast', async () => {
    // Een while True vóór de yield (de leerling wilde een achtergrondtaak):
    // de run kwam nooit terug, en elke volgende run wachtte erachter, ook met
    // verbeterde code. Alleen herladen hielp.
    const stand = await voerUit({
      'main.py': `${GRENS}import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI

@asynccontextmanager
async def lifespan(app):
    while True:
        await asyncio.sleep(0.05)
    yield

app = FastAPI(lifespan=lifespan)
`,
    });
    expect(stand.api).toBeNull();
    expect(tekst()).toMatch(/Het opstarten van je app .* was na 0\.4 seconden niet klaar/);
    // De volgende run, met goede code, start gewoon.
    expect((await voerUit({ 'main.py': GEWOON + OK })).api).not.toBeNull();
    expect((await runner.stuur({ methode: 'GET', pad: '/ok' }))?.status).toBe(200);
  }, 20_000);

  it('een stream uit een gewone generator valt ook onder de tijdgrens', async () => {
    // De vorm uit de documentatie van FastAPI: def, met time.sleep. Zonder
    // threads kwam de lus daar nooit meer aan de beurt en ging de grens niet af.
    await voerUit({
      'main.py': `${GRENS}import time
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
app = FastAPI()

@app.get("/stroom")
def stroom():
    def tikken():
        while True:
            yield "tik\\n"
            time.sleep(0.02)
    return StreamingResponse(tikken(), media_type="text/plain")
`,
    });
    const stroom = await runner.stuur({ methode: 'GET', pad: '/stroom' });
    expect(stroom).toMatchObject({ status: 200, afgebroken: 0.4 });
    expect(stroom?.tekst).toMatch(/^(tik\n){2,}/);
    await voerUit({ 'main.py': GEWOON + OK });
  }, 20_000);

  it('een endpoint dat zijn annulering inslikt, houdt de rest niet tegen', async () => {
    await voerUit({
      'main.py': `${GRENS}import asyncio
from fastapi import FastAPI
app = FastAPI()

@app.get("/wacht")
async def wacht():
    while True:
        try:
            await asyncio.sleep(0.05)
        except BaseException:
            pass

@app.get("/ok")
def ok():
    return "ok"
`,
    });
    expect(await runner.stuur({ methode: 'GET', pad: '/wacht' })).toMatchObject({ status: 504 });
    expect((await runner.stuur({ methode: 'GET', pad: '/ok' }))?.status).toBe(200);
    // En Uitvoeren komt terug.
    expect((await voerUit({ 'main.py': GEWOON + OK })).api).not.toBeNull();
  }, 20_000);

  it('een achtergrondtaak loopt na het antwoord, en zijn uitvoer en fout komen aan', async () => {
    // Het antwoord wachtte op de taak, en een taak die langer liep dan de
    // grens werd afgebroken terwijl het antwoord er al was.
    await voerUit({
      'main.py': `import asyncio
from fastapi import BackgroundTasks, FastAPI
app = FastAPI()
klaar = []

async def later(naam: str):
    await asyncio.sleep(0.3)
    klaar.append(naam)
    print("verstuurd aan", naam)

async def kapot():
    await asyncio.sleep(0.05)
    1 / 0

@app.post("/mail")
async def mail(taken: BackgroundTasks):
    taken.add_task(later, "Sam")
    return {"ok": True}

@app.post("/stuk")
async def stuk(taken: BackgroundTasks):
    taken.add_task(kapot)
    return {"ok": True}

@app.get("/klaar")
def lijst():
    return klaar
`,
    });
    const begin = Date.now();
    const mail = await runner.stuur({ methode: 'POST', pad: '/mail' });
    expect(mail).toMatchObject({ status: 200, tekst: '{"ok":true}' });
    expect(mail?.afgebroken).toBeUndefined();
    expect(Date.now() - begin).toBeLessThan(250);
    expect((await runner.stuur({ methode: 'GET', pad: '/klaar' }))?.tekst).toBe('[]');
    await new Promise((los) => setTimeout(los, 450));
    expect((await runner.stuur({ methode: 'GET', pad: '/klaar' }))?.tekst).toBe('["Sam"]');
    // De print van de taak kwam tussen twee verzoeken: die staat er ook.
    expect(tekst()).toContain('[stdout] verstuurd aan Sam\n');

    expect((await runner.stuur({ methode: 'POST', pad: '/stuk' }))?.status).toBe(200);
    await new Promise((los) => setTimeout(los, 200));
    expect(tekst()).toMatch(/\[stderr\] Fout in een achtergrondtaak op regel 13 van main\.py\n/);
    expect(tekst()).toContain('ZeroDivisionError');
  }, 20_000);

  it('een database die bovenaan main.py open staat, houdt na Uitvoeren geen slot', async () => {
    // db = SqliteDict(...) zonder autocommit en een endpoint zonder commit:
    // de oude verbinding leefde door tot de garbage collector langskwam, en
    // het eerste verzoek na Uitvoeren wachtte vijf seconden op "database is
    // locked".
    const APP = `from fastapi import FastAPI
from sqlitedict import SqliteDict
app = FastAPI()
db = SqliteDict("slot.sqlite")

@app.post("/zet")
def zet():
    db["n"] = db.get("n", 0) + 1
    return {"n": db["n"]}
`;
    await voerUit({ 'main.py': APP });
    expect((await runner.stuur({ methode: 'POST', pad: '/zet' }))?.status).toBe(200);
    await voerUit({ 'main.py': APP });
    const begin = Date.now();
    const weer = await runner.stuur({ methode: 'POST', pad: '/zet' });
    expect(weer).toMatchObject({ status: 200 });
    expect(Date.now() - begin).toBeLessThan(2000);
  }, 30_000);

  it('kiest de app zoals fastapi dev: app, dan api, dan de eerste', async () => {
    const stand = await voerUit({
      'main.py':
        'from fastapi import FastAPI\nadmin = FastAPI()\napi = FastAPI()\napi.mount("/admin", admin)\n\n@api.get("/")\ndef home():\n    return 1\n\n@admin.get("/geheim")\ndef geheim():\n    return 2\n',
    });
    expect(stand.api?.naam).toBe('api');
    expect((await runner.stuur({ methode: 'GET', pad: '/' }))?.status).toBe(200);
    expect((await runner.stuur({ methode: 'GET', pad: '/admin/geheim' }))?.status).toBe(200);
  });

  it('een verzoek heeft de headers die elke browser meestuurt', async () => {
    await voerUit({
      'main.py':
        'from fastapi import FastAPI, Header, Request\napp = FastAPI()\n\n@app.get("/wie")\ndef wie(request: Request, user_agent: str = Header()):\n    return [request.headers["accept"], user_agent]\n',
    });
    const wie = await runner.stuur({ methode: 'GET', pad: '/wie' });
    expect(wie?.status).toBe(200);
    expect(JSON.parse(wie?.tekst ?? '[]')[0]).toBe('*/*');
    // Wat de pagina zelf meegeeft, gaat voor.
    const eigen = await runner.stuur({
      methode: 'GET',
      pad: '/wie',
      headers: [['Accept', 'application/json']],
    });
    expect(JSON.parse(eigen?.tekst ?? '[]')[0]).toBe('application/json');
  });

  it('een antwoord zonder content-type dat tekst is, komt als tekst', async () => {
    await voerUit({
      'main.py':
        'from fastapi import FastAPI, Response\napp = FastAPI()\n\n@app.get("/kaal")\ndef kaal():\n    return Response("hoi")\n\n@app.get("/bytes")\ndef ruw():\n    return Response(bytes([255, 254, 0]))\n',
    });
    expect((await runner.stuur({ methode: 'GET', pad: '/kaal' }))?.tekst).toBe('hoi');
    const ruw = await runner.stuur({ methode: 'GET', pad: '/bytes' });
    expect(ruw?.tekst).toBeUndefined();
    expect(ruw?.base64).toBe('//4A');
  });

  it('zegt één keer waar een database staat en hoe lang', async () => {
    // De les belooft dat de berichten er morgen nog zijn. Hier staat de
    // database in het geheugen van de browser: na het herladen van de pagina
    // waren ze weg, zonder dat iets dat zei.
    const APP =
      'from fastapi import FastAPI\nfrom sqlitedict import SqliteDict\napp = FastAPI()\n\n@app.post("/zet")\ndef zet():\n    with SqliteDict("melding.sqlite", autocommit=True) as db:\n        db["a"] = 1\n    return 1\n';
    await voerUit({ 'main.py': APP });
    expect(tekst()).not.toContain('De database');
    await runner.stuur({ methode: 'POST', pad: '/zet' });
    expect(tekst()).toContain(
      '[system] De database melding.sqlite staat in het geheugen van de browser. Hij blijft staan als je opnieuw uitvoert, en is weg als je de pagina herlaadt. Weggooien kan onderaan het paneel API.\n',
    );
    uitvoer.length = 0;
    await runner.stuur({ methode: 'POST', pad: '/zet' });
    await voerUit({ 'main.py': APP });
    expect(tekst()).not.toContain('De database');
  });

  it('een database weggooien kan, zoals de lessen van Wachtwoorden vragen', async () => {
    // De bestandenlijst toont geen database. "Gooi gebruikers.db weg" ging in
    // de editor niet, en dan klopte in die reeks geen groen blok meer.
    const APP =
      'from fastapi import FastAPI\nfrom sqlitedict import SqliteDict\napp = FastAPI()\n\n@app.post("/zet")\ndef zet():\n    with SqliteDict("weg.db", autocommit=True) as db:\n        db["a"] = db.get("a", 0) + 1\n        return db["a"]\n';
    await voerUit({ 'main.py': APP });
    await runner.stuur({ methode: 'POST', pad: '/zet' });
    expect(await runner.databases.lijst()).toContain('weg.db');
    uitvoer.length = 0;
    await runner.databases.weg('weg.db');
    expect(await runner.databases.lijst()).not.toContain('weg.db');
    expect(tekst()).toContain('weg.db is weggegooid.');
    // Opnieuw: een lege database, en de editor zegt weer waar hij staat.
    expect((await runner.stuur({ methode: 'POST', pad: '/zet' }))?.tekst).toBe('1');
    expect(tekst()).toContain('De database weg.db');
    // Alleen een database uit het project.
    await runner.databases.weg('main.py');
    await runner.databases.weg('../../etc/passwd');
    expect(tekst()).not.toContain('main.py is weggegooid');
  });

  it('de oude schrijfwijze van TemplateResponse krijgt een waarschuwing', async () => {
    // De les belooft een TypeError; de Starlette van de editor neemt de oude
    // vorm nog aan. Zonder zin erbij leek hij gewoon goed.
    await voerUit({
      'main.py':
        'from fastapi import FastAPI, Request\nfrom fastapi.templating import Jinja2Templates\napp = FastAPI()\ntemplates = Jinja2Templates(directory="templates")\n\n@app.get("/oud")\ndef oud(request: Request):\n    return templates.TemplateResponse("p.html", {"request": request, "worp": 3})\n\n@app.get("/nieuw")\ndef nieuw(request: Request):\n    return templates.TemplateResponse(request, "p.html", {"worp": 4})\n',
      'templates/p.html': '<p>{{ worp }}</p>',
    });
    expect((await runner.stuur({ methode: 'GET', pad: '/nieuw' }))?.tekst).toBe('<p>4</p>');
    expect(tekst()).not.toContain('oude schrijfwijze');
    expect((await runner.stuur({ methode: 'GET', pad: '/oud' }))?.tekst).toBe('<p>3</p>');
    expect(tekst()).toMatch(
      /\[stderr\] Let op: dit is de oude schrijfwijze van TemplateResponse\./,
    );
  });

  it('weet welk vak in het pad schuine strepen slikt', async () => {
    const stand = await voerUit({
      'main.py':
        'from fastapi import FastAPI\napp = FastAPI()\n\n@app.get("/bestanden/{pad:path}")\ndef bestand(pad: str):\n    return pad\n\n@app.get("/boeken/{nummer}")\ndef boek(nummer: int):\n    return nummer\n',
    });
    const [bestanden, boeken] = stand.api?.endpoints ?? [];
    expect(bestanden).toMatchObject({ pad: '/bestanden/{pad}', ruim: ['pad'] });
    expect(boeken.ruim).toBeUndefined();
    expect((await runner.stuur({ methode: 'GET', pad: '/bestanden/a/b.txt' }))?.tekst).toBe(
      '"a/b.txt"',
    );
  });

  it('een schema dat niet lukt, is geen app zonder endpoints', async () => {
    // In het echt: een model waar pydantic geen schema van kan maken. Hier
    // valt het schema zelf om, zodat de test niet aan een versie van pydantic
    // hangt.
    const stand = await voerUit({
      'main.py':
        'from fastapi import FastAPI\napp = FastAPI()\n\n@app.get("/")\ndef home():\n    return "hoi"\n\ndef kapot():\n    raise RuntimeError("schema stuk")\n\napp.openapi = kapot\n',
    });
    expect(stand.api).toMatchObject({ zonderSchema: true, endpoints: [] });
    expect(tekst()).toContain('[stderr] De lijst met endpoints kon niet gemaakt worden: ');
    expect(tekst()).not.toContain('nog geen endpoints');
    expect((await runner.stuur({ methode: 'GET', pad: '/' }))?.status).toBe(200);
  });

  it('een verzoek dat achter een run in de rij staat, gaat niet naar de nieuwe app', async () => {
    // Verstuur terwijl Uitvoeren loopt: de POST kwam bij de nieuwe app uit
    // (zijn teller stond op 1), terwijl het paneel het antwoord weggooide.
    const APP =
      'from fastapi import FastAPI\napp = FastAPI()\nn = 0\n\n@app.post("/tel")\ndef tel():\n    global n\n    n += 1\n    return n\n\n@app.get("/n")\ndef stand():\n    return n\n';
    await voerUit({ 'main.py': APP });
    const run = voerUit({ 'main.py': APP });
    const tussendoor = runner.stuur({ methode: 'POST', pad: '/tel' });
    await run;
    expect(await tussendoor).toBeNull();
    expect((await runner.stuur({ methode: 'GET', pad: '/n' }))?.tekst).toBe('0');
  });

  it('sys.exit() in de startup is een fout van de start, geen losse fout', async () => {
    const los: unknown[] = [];
    const vang = (reden: unknown) => los.push(reden);
    process.on('unhandledRejection', vang);
    try {
      const stand = await voerUit({
        'main.py':
          'import sys\nfrom fastapi import FastAPI\napp = FastAPI()\n\n@app.on_event("startup")\nasync def begin():\n    sys.exit()\n',
      });
      expect(stand.api).toBeNull();
      expect(tekst()).toContain('SystemExit');
      await new Promise((r) => setTimeout(r, 50));
      expect(los).toEqual([]);
    } finally {
      process.off('unhandledRejection', vang);
    }
  });
});

// Een script als tweede bezoeker (bezoeker.ts): de code uit de route
// Veiligheid, met httpx naar http://127.0.0.1:8000, terwijl de app draait. In
// node is er geen JSPI: hier gaat het zonder lus. De weg met run_sync is in
// Chromium nagespeeld.
describe('een script naast de app', () => {
  async function draaiNaast(
    bestand: string,
    files: Record<string, string> = laatste,
  ): Promise<OutputEvent[]> {
    const eigen: OutputEvent[] = [];
    await runner.runFile?.({
      files,
      entry: bestand,
      emit: (ev) => eigen.push(ev),
      setData: () => {},
      signal: new AbortController().signal,
    });
    return eigen;
  }
  const soort = (evs: OutputEvent[], k: string) =>
    evs
      .filter((ev) => ev.kind === k)
      .map((ev) => ('text' in ev ? ev.text : ''))
      .join('');

  const APP = `from fastapi import FastAPI, Form, Request
from fastapi.responses import RedirectResponse

app = FastAPI()
sessies = {}


@app.get("/")
def home():
    print("de server zag een verzoek")
    return {"bericht": "Hallo"}


@app.post("/inloggen")
def inloggen(naam: str = Form(...)):
    sessies["abc"] = naam
    antwoord = RedirectResponse("/ik", status_code=303)
    antwoord.set_cookie("sessie_id", "abc", httponly=True)
    return antwoord


@app.get("/ik")
def ik(request: Request):
    return {"naam": sessies.get(request.cookies.get("sessie_id"))}


@app.get("/kapot")
def kapot():
    return 1 / 0
`;

  it('klopt aan bij de app die draait, en de app blijft draaien', async () => {
    await voerUit({ 'main.py': APP });
    const script =
      'import httpx\nantwoord = httpx.get("http://127.0.0.1:8000/")\nprint(antwoord.status_code)\nprint(antwoord.json())\nprint(antwoord.elapsed.total_seconds() >= 0)\n';
    const evs = await draaiNaast('bezoeker.py', { 'main.py': APP, 'bezoeker.py': script });
    // Wat de app print, staat in de uitvoer zoals bij een verzoek uit het paneel.
    expect(soort(evs, 'stdout')).toBe(
      "de server zag een verzoek\n200\n{'bericht': 'Hallo'}\nTrue\n",
    );
    // Wat de app print, staat grijs in de uitvoer, niet tussen de regels van het script.
    expect(soort(evs, 'system')).toContain('bezoeker.py draait naast je app.');
    // Elk verzoek van het script heeft een regel, zoals in de terminal van de server.
    expect(soort(evs, 'system')).toContain('GET / → 200 OK');
    expect((await runner.stuur({ methode: 'GET', pad: '/' }))?.status).toBe(200);
  });

  it('zegt na een script dat de databases veranderd kunnen zijn', async () => {
    // Het paneel ververst dan zijn lijst; eerst stond er na een script niets.
    let gemeld = 0;
    const los = runner.databases.luister(() => {
      gemeld++;
    });
    await draaiNaast('bezoeker.py', { ...laatste, 'bezoeker.py': 'print(1)\n' });
    los();
    expect(gemeld).toBe(1);
    await draaiNaast('bezoeker.py', { ...laatste, 'bezoeker.py': 'print(1)\n' });
    expect(gemeld).toBe(1);
  });

  it('een Client onthoudt cookies en volgt een omleiding', async () => {
    const script =
      'import httpx\nwith httpx.Client(follow_redirects=True) as sara:\n    r = sara.post("http://localhost:8000/inloggen", data={"naam": "Sara"})\n    print(r.status_code, r.json(), dict(sara.cookies))\n';
    const evs = await draaiNaast('sara.py', { 'main.py': APP, 'sara.py': script });
    expect(soort(evs, 'stdout')).toBe("200 {'naam': 'Sara'} {'sessie_id': 'abc'}\n");
  });

  it('een fout in de app is een 500 voor het script, en de fout staat bij de server', async () => {
    const script = 'import httpx\nprint(httpx.get("http://127.0.0.1:8000/kapot").status_code)\n';
    const evs = await draaiNaast('kapot.py', { 'main.py': APP, 'kapot.py': script });
    expect(soort(evs, 'stdout')).toBe('500\n');
    // De korte vorm, zoals bij een verzoek uit het paneel, met de regel in main.py.
    expect(soort(evs, 'stderr')).toMatch(
      /Fout op regel \d+ van main\.py \(in kapot\)\nZeroDivisionError/,
    );
    expect(soort(evs, 'stderr')).not.toContain('starlette');
  });

  it('een ander adres bereikt het script niet', async () => {
    const script = 'import httpx\nhttpx.get("https://www.example.com/")\n';
    const evs = await draaiNaast('buiten.py', { 'main.py': APP, 'buiten.py': script });
    expect(soort(evs, 'stderr')).toContain(
      'Vanuit de editor bereik je alleen je eigen app op http://127.0.0.1:8000, niet www.example.com.',
    );
  });

  it('een fout in het script noemt het script', async () => {
    const evs = await draaiNaast('fout.py', { 'main.py': APP, 'fout.py': 'x = 1\nprint(y)\n' });
    expect(soort(evs, 'stderr')).toContain('Fout op regel 2 van fout.py\nNameError');
  });

  it('zonder app zegt de editor dat, en httpx wat hij thuis ook zegt', async () => {
    await voerUit({ 'main.py': 'print("geen app")\n' });
    const script = 'import httpx\nhttpx.get("http://127.0.0.1:8000/")\n';
    const evs = await draaiNaast('bezoeker.py', { 'main.py': 'print(1)\n', 'bezoeker.py': script });
    expect(soort(evs, 'system')).toContain('Je app draait niet: druk eerst op Uitvoeren.');
    expect(soort(evs, 'system')).not.toContain('draait naast je app');
    expect(soort(evs, 'stderr')).toContain('ConnectError: [Errno 111] Connection refused');
  });

  it('een limiet met slowapi telt, zonder thread', async () => {
    // limits ruimde zijn tellers op met een threading.Timer: "can't start new thread".
    const app = `from fastapi import FastAPI, Request
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)
app = FastAPI()
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


@app.get("/")
@limiter.limit("3/minute")
def home(request: Request):
    return "ok"
`;
    await voerUit({ 'main.py': app });
    expect((await runner.stuur({ methode: 'GET', pad: '/' }))?.status).toBe(200);
    const script =
      'import httpx\nprint([httpx.get("http://127.0.0.1:8000/").status_code for _ in range(3)])\n';
    const evs = await draaiNaast('meet.py', { 'main.py': app, 'meet.py': script });
    expect(soort(evs, 'stdout')).toBe('[200, 200, 429]\n');
  });

  it('na een script staan de pakketten er nog', async () => {
    // sys.path.pop(0) vanuit JavaScript haalde het laatste element weg:
    // site-packages. Daarna gaf elke import van argon2 ModuleNotFoundError.
    await draaiNaast('x.py', { 'main.py': 'print(1)\n', 'x.py': 'x = 1\n' });
    expect(await runnerPython('import sys\nsys.path[-1]')).toMatch(/site-packages$/);
    expect(await runnerPython('import argon2, slowapi\n"ok"')).toBe('ok');
  });

  it('Argon2 werkt in de app', async () => {
    const app =
      'from argon2 import PasswordHasher\nfrom fastapi import FastAPI\n\nph = PasswordHasher()\napp = FastAPI()\n\n\n@app.get("/")\ndef home():\n    h = ph.hash("geheim")\n    return [h.startswith("$argon2id$"), ph.verify(h, "geheim")]\n';
    await voerUit({ 'main.py': app });
    expect((await runner.stuur({ methode: 'GET', pad: '/' }))?.tekst).toBe('[true,true]');
  });

  // Node 22 heeft geen JSPI: dan draait de brug de app zelf af. Node 24 en
  // Chrome hebben het wel, en dan wacht run_sync gewoon.
  const jspi =
    typeof (WebAssembly as unknown as { Suspending?: unknown }).Suspending === 'function';
  it.skipIf(jspi)('zonder JSPI zegt een script dat het niet kan wachten', async () => {
    const app =
      'import asyncio\nfrom fastapi import FastAPI\napp = FastAPI()\n\n\n@app.get("/")\nasync def traag():\n    await asyncio.sleep(0.05)\n    return 1\n';
    await voerUit({ 'main.py': app });
    const script = 'import httpx\nprint(httpx.get("http://127.0.0.1:8000/").status_code)\n';
    const evs = await draaiNaast('wacht.py', { 'main.py': app, 'wacht.py': script });
    // Geen 500 van de app: de leerling zocht dan een fout in zijn code.
    expect(soort(evs, 'stdout')).toBe('');
    expect(soort(evs, 'system')).not.toContain('500');
    expect(soort(evs, 'stderr')).toContain('RuntimeError');
    expect(soort(evs, 'stderr')).toContain('In Chrome en Edge kan het wel.');
  });

  it('na het script blijft de uitvoer van de app aangesloten', async () => {
    // runPythonStream zette stdout terug op de standaard: wat een taak van
    // de app daarna printte, verdween in de console van de browser.
    const app = `import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI


@asynccontextmanager
async def leven(app):
    async def tik():
        for i in range(40):
            await asyncio.sleep(0.01)
            print(f"tik {i}")
    taak = asyncio.create_task(tik())
    yield
    taak.cancel()


app = FastAPI(lifespan=leven)
`;
    await voerUit({ 'main.py': app });
    await draaiNaast('niets.py', { 'main.py': app, 'niets.py': 'x = 1\n' });
    const voor = tekst()
      .split('\n')
      .filter((r) => r.includes('tik')).length;
    await new Promise((r) => setTimeout(r, 200));
    const na = tekst()
      .split('\n')
      .filter((r) => r.includes('tik')).length;
    expect(na).toBeGreaterThan(voor);
  });

  it('een bestand met gegevens houdt wat de app erin schreef', async () => {
    // Elke Draai schreef de projectbestanden opnieuw, ook data.json onder de
    // app die erin bewaarde: twee keer POST gaf twee keer 1.
    const app = `import json
from fastapi import FastAPI

app = FastAPI()


@app.post("/tel")
def tel():
    with open("data.json") as f:
        n = json.load(f)["n"] + 1
    with open("data.json", "w") as f:
        json.dump({"n": n}, f)
    return n
`;
    const files = {
      'main.py': app,
      'data.json': '{"n": 0}',
      'tel.py': 'import httpx\nprint(httpx.post("http://127.0.0.1:8000/tel").json())\n',
    };
    await voerUit(files);
    expect(soort(await draaiNaast('tel.py', files), 'stdout')).toBe('1\n');
    expect(soort(await draaiNaast('tel.py', files), 'stdout')).toBe('2\n');
  });

  it('zegt het als de app een oude versie is', async () => {
    await voerUit({ 'main.py': APP });
    const script = 'import httpx\nprint(httpx.get("http://127.0.0.1:8000/geheim").status_code)\n';
    const evs = await draaiNaast('b.py', { 'main.py': `${APP}\n# nieuw\n`, 'b.py': script });
    expect(soort(evs, 'system')).toContain('je app is veranderd sinds Uitvoeren');
    expect(soort(evs, 'stdout')).toBe('404\n');
  });

  it('een script in een map importeert zijn buurbestand', async () => {
    const files = {
      'main.py': APP,
      'scripts/meet.py': 'import hulp\nprint(hulp.x)\n',
      'scripts/hulp.py': 'x = 5\n',
    };
    expect(soort(await draaiNaast('scripts/meet.py', files), 'stdout')).toBe('5\n');
  });

  it('zegt welk deel van een verkeerd adres niet klopt', async () => {
    await voerUit({ 'main.py': APP });
    const script = `import httpx
for adres in ["http://127.0.0.1:8080/", "https://127.0.0.1:8000/", "http://localhost./", "http://localhost.:8000/"]:
    try:
        print(httpx.get(adres).status_code)
    except httpx.ConnectError as e:
        print(e)
`;
    const evs = await draaiNaast('adres.py', { 'main.py': APP, 'adres.py': script });
    expect(soort(evs, 'stdout').split('\n')).toEqual([
      'Je app luistert op poort 8000, niet op poort 8080: gebruik http://127.0.0.1:8000/',
      'Je app spreekt hier http, geen https: gebruik http://127.0.0.1:8000/',
      'Je app luistert op poort 8000, niet op poort 80: gebruik http://127.0.0.1:8000/',
      'de server zag een verzoek',
      '200',
      '',
    ]);
  });

  it('na een ander project praat een script niet met de app van het vorige', async () => {
    await voerUit({ 'main.py': APP });
    runner.reset?.();
    const evs = await draaiNaast('b.py', {
      'main.py': KLEINE_APP,
      'b.py': 'import httpx\nhttpx.get("http://127.0.0.1:8000/")\n',
    });
    expect(soort(evs, 'system')).toContain(GEEN_APP_VOOR_SCRIPT);
    expect(soort(evs, 'system')).not.toContain('is veranderd sinds Uitvoeren');
    expect(soort(evs, 'stderr')).toContain('Connection refused');
  });

  it('een script dat de app niet nodig heeft, krijgt geen melding over de app', async () => {
    // Doorloop als leerling: maak_hash.py en lees_sessies.py kregen "Je app
    // draait niet", terwijl de les zegt dat de server niet hoeft te draaien.
    runner.reset?.();
    const evs = await draaiNaast('hash.py', {
      'main.py': KLEINE_APP,
      'hash.py': 'import hashlib\nprint(hashlib.sha256(b"a").hexdigest()[:8])\n',
    });
    expect(soort(evs, 'stdout')).toBe('ca978112\n');
    expect(soort(evs, 'system')).not.toContain(GEEN_APP_VOOR_SCRIPT);
    // Klopt het twee keer aan, dan staat de melding er één keer.
    const twee = await draaiNaast('b.py', {
      'main.py': KLEINE_APP,
      'b.py':
        'import httpx\nfor _ in range(2):\n    try:\n        httpx.get("http://127.0.0.1:8000/")\n    except httpx.ConnectError:\n        print("geen")\n',
    });
    expect(soort(twee, 'stdout')).toBe('geen\ngeen\n');
    expect(soort(twee, 'system').split(GEEN_APP_VOOR_SCRIPT)).toHaveLength(2);
  });

  it('het script staat zelf ook in Pyodide, ook als het na Uitvoeren kwam', async () => {
    await voerUit({ 'main.py': KLEINE_APP });
    const evs = await draaiNaast('nieuw.py', {
      'main.py': KLEINE_APP,
      'nieuw.py': 'from pathlib import Path\nprint(len(Path(__file__).read_text()) > 0)\n',
    });
    expect(soort(evs, 'stdout')).toBe('True\n');
  });

  // Een derde review.
  it('buiten een script gaat httpx niet naar de app, en krijgt het geen melding van de editor', async () => {
    // De brug zat in de gedeelde Pyodide: na het eerste FastAPI-project
    // kreeg elk ander project dat een site op internet vroeg de melding.
    await voerUit({ 'main.py': KLEINE_APP });
    const uit = (await runnerPython(`
import httpx
try:
    httpx.get("http://127.0.0.1:9/", timeout=2)
    r = "geen fout"
except Exception as e:
    r = str(e)
r`)) as string;
    expect(uit).not.toContain('Vanuit de editor');
    expect(uit).not.toContain('luistert op poort');
  });

  it('een script ziet een hulpbestand zoals het nu is, de app zijn eigen versie', async () => {
    const app =
      'from fastapi import FastAPI\nimport rekenen\napp = FastAPI()\n\n@app.get("/")\ndef home():\n    return rekenen.WAARDE\n';
    const script =
      'import httpx\nimport rekenen\nprint(rekenen.WAARDE, httpx.get("http://127.0.0.1:8000/").text)\n';
    await voerUit({ 'main.py': app, 'rekenen.py': 'WAARDE = 1\n' });
    const nu = { 'main.py': app, 'rekenen.py': 'WAARDE = 2\n', 'meet.py': script };
    const evs = await draaiNaast('meet.py', nu);
    // Thuis: het script in een eigen proces leest 2, de server draait nog 1.
    expect(soort(evs, 'stdout')).toBe('2 1\n');
    expect(soort(evs, 'system')).toContain('je app is veranderd sinds Uitvoeren');
    // En de app houdt zijn versie na het script.
    expect((await runner.stuur({ methode: 'GET', pad: '/' }))?.tekst).toBe('1');
    // Een tweede run van het script ziet een nieuwe wijziging ook.
    const weer = await draaiNaast('meet.py', { ...nu, 'rekenen.py': 'WAARDE = 3\n' });
    expect(soort(weer, 'stdout')).toBe('3 1\n');
  });

  it('een bestand dat alleen via een script in Pyodide kwam, gaat weg met het project', async () => {
    await voerUit({ 'main.py': KLEINE_APP });
    await draaiNaast('b.py', {
      'main.py': KLEINE_APP,
      'b.py': 'import oud\n',
      'oud.py': 'X = 1\n',
    });
    await voerUit({ 'main.py': `import oud\n${KLEINE_APP}` });
    expect(tekst()).toContain('ModuleNotFoundError');
  });

  it.runIf(jspi)(
    'een verzoek van een script dat de tijdgrens haalt, zegt dat',
    async () => {
      const app =
        'import asyncio\nfrom fastapi import FastAPI\napp = FastAPI()\n\n@app.get("/x")\nasync def x():\n    while True:\n        await asyncio.sleep(1)\n';
      await voerUit({ 'main.py': app });
      const evs = await draaiNaast('b.py', {
        'main.py': app,
        'b.py': 'import httpx\nprint(httpx.get("http://127.0.0.1:8000/x").status_code)\n',
      });
      expect(soort(evs, 'system')).toContain('seconden afgebroken');
    },
    30_000,
  );

  it('Stop laat het volgende verzoek van het script stoppen, zoals Ctrl+C', async () => {
    await voerUit({ 'main.py': APP });
    const uit = await runner.stop?.();
    expect(uit).toBeUndefined();
    // Een volgende Draai begint weer zonder stop.
    const evs = await draaiNaast('b.py', {
      'main.py': APP,
      'b.py': 'import httpx\nprint(httpx.get("http://127.0.0.1:8000/").status_code)\n',
    });
    expect(soort(evs, 'stdout')).toContain('200');
  });
});

describe('de brug geeft de bytes heel door', () => {
  // Met JSPI (Chrome) ging de body als tekst mee: bytes die geen UTF-8 zijn,
  // werden �, en een antwoord in latin-1 kwam verminkt terug. Node heeft
  // geen JSPI; hier gaat hetzelfde verzoek door verzoek() van de runner, zoals
  // run_sync het doet.
  it('heen en terug, ook in latin-1', async () => {
    const app = `from fastapi import FastAPI, Request
from fastapi.responses import Response

app = FastAPI()


@app.post("/echo")
async def echo(request: Request):
    return Response(content=await request.body(), media_type="application/octet-stream")


@app.get("/cafe")
def cafe():
    return Response(content="café".encode("latin-1"), media_type="text/plain; charset=latin-1")
`;
    await voerUit({ 'main.py': app });
    const uit = await runnerPython(`
import json
import _coderius_bezoeker as b
import _coderius_fastapi as s
a = json.loads(await s.verzoek(b._verzoek_json("POST", "/echo", [], bytes([255, 0, 128, 65]))))
echo = b._uit_json(a)[2].hex()
a = json.loads(await s.verzoek(b._verzoek_json("GET", "/cafe", [], b"")))
cafe = b._uit_json(a)[2].decode("latin-1")
echo + " " + cafe
`);
    expect(uit).toBe('ff008041 café');
  });
});

describe('een stop in de brug', () => {
  it('geeft KeyboardInterrupt bij het volgende verzoek', async () => {
    await voerUit({ 'main.py': KLEINE_APP });
    const uit = await runnerPython(`
import httpx
import _coderius_bezoeker as b
b.gestopt = lambda: True
b.actief = True
try:
    httpx.get("http://127.0.0.1:8000/")
    uit = "geen stop"
except KeyboardInterrupt:
    uit = "gestopt"
finally:
    b.gestopt = None
    b.actief = False
uit
`);
    expect(uit).toBe('gestopt');
  });
});
