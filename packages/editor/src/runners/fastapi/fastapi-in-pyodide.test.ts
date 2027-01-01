import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PYODIDE_DIR } from '@coderius/python-runner/pyodide-in-node';
import { siteDir } from '@coderius/shared/sites';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  EXTRA,
  EXTRA_VEILIGHEID,
  INSTALLEER,
  PAKKETTEN,
  PAKKETTEN_VEILIGHEID,
  START,
  STOP,
  verzoekCode,
} from './server';
import { type Antwoord, type Verzoek, endpointsUit } from './verzoek';

// De FastAPI-runner met de echte Pyodide en de wheels die de IDE serveert
// (sites/informatica/ide/static/pyodide, haal:wheels). Zo is dit ook de test
// dat die set compleet is: ontbreekt er een wheel, dan laadt fastapi hier niet.
// Wat alleen een browser ziet (het paneel, het voorbeeld van een pagina), is
// in Chromium nagespeeld.

const ROOT = fileURLToPath(new URL('../../../../..', import.meta.url));
const WHEELS = join(ROOT, siteDir('ide'), 'static', 'pyodide');

// biome-ignore lint/suspicious/noExplicitAny: Pyodide levert hier geen types.
let pyodide: any;
const uitvoer: string[] = [];

/** Draait een startbestand zoals de runner: in verse globals, en start de app. */
async function start(code: string): Promise<Record<string, unknown>> {
  const ruimte = pyodide.runPython('dict()');
  try {
    // Zoals de runner: eerst stopt de vorige app.
    await pyodide.runPythonAsync(STOP);
    await pyodide.runPythonAsync(code, { globals: ruimte });
    return JSON.parse(await pyodide.runPythonAsync(START, { globals: ruimte }));
  } finally {
    ruimte.destroy();
  }
}

async function stuur(verzoek: Verzoek): Promise<Antwoord> {
  return JSON.parse(await pyodide.runPythonAsync(verzoekCode(JSON.stringify(verzoek))));
}

const APP = `
from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import HTMLResponse
from pydantic import BaseModel

app = FastAPI()
items = {1: "appel"}


class Item(BaseModel):
    naam: str
    prijs: float = 1.0


def teller():
    yield 5


@app.get("/")
def home():
    print("home is aangeroepen")
    return {"bericht": "Hallo"}


@app.get("/items/{item_id}")
def lees_item(item_id: int, q: str | None = None, n: int = Depends(teller)):
    if item_id not in items:
        raise HTTPException(status_code=404, detail="Dat item bestaat niet")
    return {"id": item_id, "naam": items[item_id], "q": q, "n": n}


@app.post("/items", status_code=201)
async def maak_item(item: Item):
    items[len(items) + 1] = item.naam
    return item


@app.get("/pagina", response_class=HTMLResponse)
def pagina():
    return "<h1>Hallo</h1>"


@app.get("/kapot")
def kapot():
    return 1 / 0
`;

beforeAll(async () => {
  const mod = await import(/* @vite-ignore */ pathToFileURL(join(PYODIDE_DIR, 'pyodide.mjs')).href);
  pyodide = await mod.loadPyodide({
    indexURL: PYODIDE_DIR,
    // De runtime uit node_modules, de wheels uit de static-map van de IDE:
    // in de browser staan ze samen onder <baseUrl>pyodide/.
    packageBaseUrl: `${WHEELS}/`,
    stdout: (regel: string) => uitvoer.push(regel),
  });
  await pyodide.loadPackage(PAKKETTEN, { messageCallback: () => {} });
  pyodide.runPython(INSTALLEER);
}, 120_000);

describe('de pakketten van PyPI', () => {
  it('de runner vraagt precies wat de IDE serveert', () => {
    // De runner haalt de bestanden uit EXTRA op naast de runtime; de IDE zet
    // ze daar met haal:wheels uit pyodide-pypi.json. Een nieuwe versie in het
    // ene en niet in het andere is een 404 bij de eerste run.
    const lijst = JSON.parse(
      readFileSync(join(ROOT, siteDir('ide'), 'pyodide-pypi.json'), 'utf8'),
    ) as { bestand: string; licentie?: boolean }[];
    // De licentie van een pakket staat ernaast; die laadt de runner niet.
    const pakketten = lijst.filter((p) => !p.licentie).map((p) => p.bestand);
    expect(pakketten.sort()).toEqual([...EXTRA, ...EXTRA_VEILIGHEID].sort());
    for (const { bestand } of lijst) expect(existsSync(join(WHEELS, bestand)), bestand).toBe(true);
  });
});

describe('de pakketten uit Pyodide', () => {
  it('de IDE haalt de wheels van elk pakket dat de runner laadt', () => {
    // Een pakket erbij in PAKKETTEN zonder het in haal:wheels te zetten: dan
    // staat de wheel er niet, en loadPackage meldt dat pas in de browser.
    const pkg = JSON.parse(readFileSync(join(ROOT, siteDir('ide'), 'package.json'), 'utf8'));
    const gevraagd = (pkg.scripts['haal:wheels'] as string).split(/\s+/);
    for (const pakket of [...PAKKETTEN, ...PAKKETTEN_VEILIGHEID]) {
      expect(gevraagd, pakket).toContain(pakket);
    }
  });
});

describe('een FastAPI-app in Pyodide', () => {
  it('vindt de app en zijn endpoints', async () => {
    const gestart = await start(APP);
    expect(gestart.naam).toBe('app');
    expect(endpointsUit(gestart.schema).map((e) => `${e.methode} ${e.pad}`)).toEqual([
      'GET /',
      'GET /items/{item_id}',
      'POST /items',
      'GET /pagina',
      'GET /kapot',
    ]);
  });

  it('een gewone def-endpoint antwoordt (Pyodide kent geen threads)', async () => {
    // Starlette draait een endpoint zonder async in een threadpool; zonder de
    // omweg in server.ts gaf elk zo'n endpoint "can't start new thread".
    await start(APP);
    uitvoer.length = 0;
    const antwoord = await stuur({ methode: 'GET', pad: '/' });
    expect(antwoord.status).toBe(200);
    expect(JSON.parse(antwoord.tekst ?? '')).toEqual({ bericht: 'Hallo' });
    expect(uitvoer).toContain('home is aangeroepen');
  });

  it('leest het pad, de query en een dependency met yield', async () => {
    await start(APP);
    const antwoord = await stuur({ methode: 'GET', pad: '/items/1?q=rood' });
    expect(JSON.parse(antwoord.tekst ?? '')).toEqual({ id: 1, naam: 'appel', q: 'rood', n: 5 });
  });

  it('een waarde die niet klopt geeft 422, een onbekend pad 404', async () => {
    await start(APP);
    expect((await stuur({ methode: 'GET', pad: '/items/abc' })).status).toBe(422);
    expect((await stuur({ methode: 'GET', pad: '/items/9' })).status).toBe(404);
    expect((await stuur({ methode: 'GET', pad: '/nergens' })).status).toBe(404);
    expect((await stuur({ methode: 'DELETE', pad: '/' })).status).toBe(405);
  });

  it('een POST met JSON maakt iets, en de app onthoudt het tot de volgende start', async () => {
    await start(APP);
    const gemaakt = await stuur({
      methode: 'POST',
      pad: '/items',
      headers: [['content-type', 'application/json']],
      body: JSON.stringify({ naam: 'peer' }),
    });
    expect(gemaakt.status).toBe(201);
    expect(JSON.parse(gemaakt.tekst ?? '')).toEqual({ naam: 'peer', prijs: 1.0 });
    expect((await stuur({ methode: 'GET', pad: '/items/2' })).status).toBe(200);
    // Opnieuw uitvoeren is de server opnieuw starten: de lijst is weer leeg.
    await start(APP);
    expect((await stuur({ methode: 'GET', pad: '/items/2' })).status).toBe(404);
  });

  it('een HTML-antwoord komt als tekst met zijn content-type', async () => {
    await start(APP);
    const antwoord = await stuur({ methode: 'GET', pad: '/pagina' });
    expect(antwoord.tekst).toBe('<h1>Hallo</h1>');
    expect(antwoord.headers).toContainEqual(['content-type', 'text/html; charset=utf-8']);
  });

  it('een fout in de code geeft 500 met de regel in het startbestand', async () => {
    await start(APP);
    const antwoord = await stuur({ methode: 'GET', pad: '/kapot' });
    expect(antwoord.status).toBe(500);
    expect(antwoord.fout).toEqual({
      tekst: 'ZeroDivisionError: division by zero',
      bestand: null,
      regel: APP.split('\n').findIndex((r) => r.includes('1 / 0')) + 1,
      functie: 'kapot',
    });
  });

  it('zegt het als er geen app is', async () => {
    expect(await start('x = 1')).toEqual({ fout: 'geen-app' });
    expect(await stuur({ methode: 'GET', pad: '/' })).toEqual({ geen_app: true });
  });

  it('uvicorn.run in het startbestand is geen fout', async () => {
    uitvoer.length = 0;
    const gestart = await start(
      'import uvicorn\nfrom fastapi import FastAPI\napi = FastAPI()\nuvicorn.run(api)',
    );
    expect(gestart.naam).toBe('api');
    expect(uitvoer.join('\n')).toContain('uvicorn.run() doet hier niets');
  });

  it('draait startup en shutdown van de app (lifespan)', async () => {
    const MET_LIFESPAN = `
from contextlib import asynccontextmanager
from fastapi import FastAPI

stand = {}


@asynccontextmanager
async def lifespan(app):
    stand["db"] = "open"
    print("startup")
    yield
    print("shutdown")


app = FastAPI(lifespan=lifespan)


@app.get("/")
def home():
    return stand
`;
    uitvoer.length = 0;
    await start(MET_LIFESPAN);
    expect(uitvoer).toContain('startup');
    expect(JSON.parse((await stuur({ methode: 'GET', pad: '/' })).tekst ?? '')).toEqual({
      db: 'open',
    });
    await start(APP);
    expect(uitvoer).toContain('shutdown');
  });

  it('een startup die omvalt, start de app niet', async () => {
    const gestart = await start(`
from fastapi import FastAPI
app = FastAPI()

@app.on_event("startup")
def begin():
    raise ValueError("geen database")
`);
    expect(gestart.fout).toBe('start');
    expect(gestart.waar).toMatchObject({ tekst: 'ValueError: geen database', functie: 'begin' });
    expect(await stuur({ methode: 'GET', pad: '/' })).toEqual({ geen_app: true });
  });

  it('stop sluit de app af', async () => {
    await start(APP);
    await pyodide.runPythonAsync(STOP);
    expect(await stuur({ methode: 'GET', pad: '/' })).toEqual({ geen_app: true });
  });

  it('templates en statische bestanden uit het project werken', async () => {
    pyodide.FS.mkdirTree('/home/pyodide/templates');
    pyodide.FS.mkdirTree('/home/pyodide/static');
    pyodide.FS.writeFile('/home/pyodide/templates/hallo.html', '<h1>Hallo {{ naam }}</h1>');
    pyodide.FS.writeFile('/home/pyodide/static/stijl.css', 'h1 { color: green; }');
    await start(`
from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

app = FastAPI()
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")


@app.get("/")
def home(request: Request):
    return templates.TemplateResponse(request, "hallo.html", {"naam": "Sam"})
`);
    expect((await stuur({ methode: 'GET', pad: '/' })).tekst).toBe('<h1>Hallo Sam</h1>');
    const css = await stuur({ methode: 'GET', pad: '/static/stijl.css' });
    expect(css.tekst).toBe('h1 { color: green; }');
    expect(css.headers).toContainEqual(['content-type', 'text/css; charset=utf-8']);
  });
});
