// De Python-kant van de FastAPI-runner. In de browser is er geen server en
// geen poort: de editor roept de app van de leerling zelf aan, zoals uvicorn
// dat doet (ASGI: een scope, receive en send), en geeft het antwoord terug als
// JSON. fastapi-in-pyodide.test.ts draait dit met de echte Pyodide en de
// wheels van de IDE.

/** De naam waaronder de hulpmodule in sys.modules staat. */
export const MODULE = '_coderius_fastapi';

/** De pakketten die de runner laadt (uit <baseUrl>pyodide/, zie haal:wheels van de IDE). */
export const PAKKETTEN = ['fastapi', 'sqlite3'];

/**
 * Pakketten van PyPI die niet in de distributie van Pyodide zitten. De
 * bestanden staan naast de wheels (pyodide-pypi.json van de IDE, met hun
 * sha256); de runner haalt ze op en INSTALLEER_EXTRA zet ze in site-packages.
 */
export const EXTRA = [
  // Form(...) en request.form(): zonder dit pakket weigert FastAPI een
  // endpoint met Form al bij het starten.
  'python_multipart-0.0.34-py3-none-any.whl',
  // De database van de cursus Fullstack. PyPI heeft alleen de bron; het
  // pakket is één bestand, dat het ophaalscript eruit haalt.
  'sqlitedict-2.1.0.py',
] as const;

/** Waar de runner een bestand uit EXTRA neerzet voordat INSTALLEER_EXTRA draait. */
export const EXTRA_MAP = '/tmp/coderius-extra';

/**
 * Zet de bestanden uit EXTRA in site-packages: een wheel uitgepakt, een los
 * bestand `<module>-<versie>.py` als `<module>.py`. Mag vaker draaien.
 */
export const INSTALLEER_EXTRA = `
import importlib, os, shutil, sysconfig, zipfile

def _coderius_extra():
    doel = sysconfig.get_paths()['purelib']
    for naam in sorted(os.listdir(${JSON.stringify(EXTRA_MAP)})):
        pad = os.path.join(${JSON.stringify(EXTRA_MAP)}, naam)
        if naam.endswith('.whl'):
            with zipfile.ZipFile(pad) as wheel:
                wheel.extractall(doel)
        elif naam.endswith('.py'):
            shutil.copyfile(pad, os.path.join(doel, naam.split('-')[0] + '.py'))
        os.remove(pad)
    importlib.invalidate_caches()

_coderius_extra()
del _coderius_extra
`;

const BRON = `
import asyncio, base64, json, sys, time, traceback, types
from urllib.parse import quote, unquote

# Pyodide kent geen threads. Starlette draait een gewone def-endpoint, een
# gewone dependency en het lezen van een bestand in een threadpool
# (anyio.to_thread.run_sync), en dat gaf "can't start new thread" bij elk
# endpoint zonder async. Hier draait zo'n functie direct.
import anyio.to_thread

async def _direct(func, *args, **kwargs):
    return func(*args)

anyio.to_thread.run_sync = _direct

# uvicorn bestaat hier niet. Staat er in main.py toch uvicorn.run(app), dan
# hoeft dat geen ModuleNotFoundError te zijn: de editor stuurt de verzoeken.
if 'uvicorn' not in sys.modules:
    _uvicorn = types.ModuleType('uvicorn')

    def _run(*args, **kwargs):
        print('uvicorn.run() doet hier niets: de editor stuurt de verzoeken zelf naar je app.')

    _uvicorn.run = _run
    sys.modules['uvicorn'] = _uvicorn

# sqlitedict houdt zijn verbinding met de database in een eigen thread en
# praat ermee via een wachtrij. Zonder threads bleef SqliteDict(...) hangen op
# "can't start new thread". Deze verbinding doet hetzelfde werk direct; de
# klasse SqliteDict zelf is die van het pakket.
try:
    import sqlitedict as _sqlitedict
except ImportError:
    _sqlitedict = None

if _sqlitedict is not None:
    import logging, sqlite3

    class _Direct:
        def __init__(self, filename, autocommit, journal_mode, outer_stack=True):
            self.filename = filename
            self.autocommit = autocommit
            self.journal_mode = journal_mode
            self.exception = None
            self.log = logging.getLogger('sqlitedict.SqliteMultithread')
            if autocommit:
                self._conn = sqlite3.connect(filename, isolation_level=None, check_same_thread=False)
            else:
                self._conn = sqlite3.connect(filename, check_same_thread=False)
            self._conn.execute('PRAGMA journal_mode = %s' % journal_mode)
            self._conn.text_factory = str
            self._cursor = self._conn.cursor()
            self._conn.commit()
            self._cursor.execute('PRAGMA synchronous=OFF')

        def check_raise_error(self):
            pass

        def execute(self, req, arg=None, res=None):
            self._cursor.execute(req, arg or tuple())
            if self.autocommit:
                self._conn.commit()

        def executemany(self, req, items):
            for item in items:
                self.execute(req, item)

        def select(self, req, arg=None):
            return iter(self._cursor.execute(req, arg or tuple()).fetchall())

        def select_one(self, req, arg=None):
            return next(self.select(req, arg), None)

        def commit(self, blocking=True):
            self._conn.commit()

        def close(self, force=False):
            if self._conn is not None:
                self._conn.close()
                self._conn = None

    _sqlitedict.SqliteMultithread = _Direct

_app = None
_state = {}
_loop = None  # (taak, postvak in, postvak uit) van de lifespan die loopt
# Wat er al liep toen de vorige app stopte: alles wat er daarna bij kwam
# (asyncio.create_task in een startup of een endpoint), is van de app.
_niet_van_de_app = None


async def _stop_lifespan():
    """Shutdown van de app. Geeft de fout als die er was, anders None."""
    global _loop
    if _loop is None:
        return None
    taak, inbox, uit = _loop
    _loop = None
    fout = None
    if not taak.done():
        await inbox.put({'type': 'lifespan.shutdown'})
        try:
            bericht = await asyncio.wait_for(uit.get(), 2)
            if bericht['type'] == 'lifespan.shutdown.failed':
                fout = {'tekst': (bericht.get('message') or 'De shutdown gaf een fout.').strip().splitlines()[-1], 'bestand': None, 'regel': None, 'functie': None}
        except Exception:
            pass
    taak.cancel()
    try:
        await taak
    except asyncio.CancelledError:
        pass
    except BaseException as e:
        fout = _fout_van(e)
    return fout


async def _start_lifespan(app):
    """Startup van de app (lifespan, on_event). Geeft de fout, of None."""
    global _loop
    inbox, uit = asyncio.Queue(), asyncio.Queue()
    scope = {'type': 'lifespan', 'asgi': {'version': '3.0', 'spec_version': '2.0'}, 'state': _state}
    taak = asyncio.ensure_future(app(scope, inbox.get, uit.put))
    await inbox.put({'type': 'lifespan.startup'})
    eerste = asyncio.ensure_future(uit.get())
    # De app zegt dat hij gestart is, of valt om voordat hij iets zegt.
    await asyncio.wait({taak, eerste}, return_when=asyncio.FIRST_COMPLETED)
    if eerste.done() and eerste.result()['type'] == 'lifespan.startup.complete':
        _loop = (taak, inbox, uit)
        return None
    eerste.cancel()
    try:
        # Starlette meldt de fout en gooit hem daarna: zo komt de regel mee.
        await asyncio.wait_for(taak, 2)
    except asyncio.TimeoutError:
        return {'tekst': 'De app kon niet starten.', 'bestand': None, 'regel': None, 'functie': None}
    except BaseException as e:
        return _fout_van(e)
    return {'tekst': 'De app stopte tijdens het starten.', 'bestand': None, 'regel': None, 'functie': None}


async def start(ruimte):
    """Zoekt de FastAPI-app in de globals van het startbestand en start hem."""
    global _app
    _state.clear()
    from fastapi import FastAPI
    apps = [(naam, w) for naam, w in ruimte.items() if isinstance(w, FastAPI)]
    if not apps:
        return json.dumps({'fout': 'geen-app'})
    naam, app = next(((n, w) for n, w in apps if n == 'app'), apps[0])
    fout = await _start_lifespan(app)
    if fout:
        return json.dumps({'fout': 'start', 'waar': fout})
    _app = app
    # Een WebSocket staat niet in het schema, en het paneel kan er geen
    # openen: zonder melding leek het endpoint gewoon weg.
    from starlette.routing import WebSocketRoute
    websockets = [r.path for r in app.routes if isinstance(r, WebSocketRoute)]
    try:
        schema = app.openapi()
    except Exception as e:
        return json.dumps({'naam': naam, 'schema': None, 'websockets': websockets, 'fout_schema': f'{type(e).__name__}: {e}'})
    return json.dumps({'naam': naam, 'schema': schema, 'websockets': websockets})


async def stop():
    """
    De app stopt: shutdown van de lifespan, geen verzoeken meer, en de taken
    die de app startte (asyncio.create_task) houden op. De runner roept dit
    aan vóór elke run: eerst stopt de oude server, dan start de nieuwe. Geeft
    JSON: de fout van de shutdown, of null.
    """
    global _app, _niet_van_de_app
    _app = None
    fout = await _stop_lifespan()
    nu = asyncio.current_task()
    if _niet_van_de_app is not None:
        for taak in asyncio.all_tasks():
            if taak is not nu and taak not in _niet_van_de_app and not taak.done():
                taak.cancel()
        # Eén ronde van de lus, zodat een taak zijn annulering nog afhandelt.
        await asyncio.sleep(0)
    import weakref
    _niet_van_de_app = weakref.WeakSet(asyncio.all_tasks())
    return json.dumps(fout)


_PROJECT = '/home/pyodide/'


def _fout_van(e):
    """De fout en de laatste regel in de code van de leerling waar hij langs kwam."""
    uit = {'tekst': traceback.format_exception_only(e)[-1].strip(), 'bestand': None, 'regel': None, 'functie': None}
    for stap in traceback.extract_tb(e.__traceback__):
        # <exec> is het startbestand: dat draait de editor als tekst.
        eigen = stap.filename == '<exec>' or stap.filename.startswith(_PROJECT)
        if eigen:
            uit['bestand'] = None if stap.filename == '<exec>' else stap.filename[len(_PROJECT):]
            uit['regel'] = stap.lineno
            uit['functie'] = stap.name
    return uit


_QUERY_VEILIG = "%/:=&?~#+!$,;'@()*[]"

# Zo lang wacht de editor op een antwoord. Een endpoint dat niet terugkeert
# (een stream zonder eind, een sleep van een uur) hield anders elk volgend
# verzoek en elke run tegen: er is één Python, en alles wacht op zijn beurt.
TIJDGRENS = 10

_TEKST = ('text/', 'application/json', 'application/xml', 'application/javascript', 'image/svg+xml')


async def verzoek(tekst):
    """Eén verzoek naar de app. Krijgt en geeft JSON."""
    if _app is None:
        return json.dumps({'geen_app': True})
    v = json.loads(tekst)
    pad, _, query = v['pad'].partition('?')
    body = (v.get('body') or '').encode()
    headers = [(str(k).lower().encode('latin-1', 'replace'), str(w).encode('latin-1', 'replace')) for k, w in v.get('headers') or []]
    namen = {k for k, _ in headers}
    if b'host' not in namen:
        headers.append((b'host', b'localhost:8000'))
    if body and b'content-length' not in namen:
        headers.append((b'content-length', str(len(body)).encode()))
    scope = {
        'type': 'http',
        'asgi': {'version': '3.0', 'spec_version': '2.3'},
        'http_version': '1.1',
        'method': v['methode'].upper(),
        'scheme': 'http',
        'path': unquote(pad),
        'raw_path': quote(pad, safe=_QUERY_VEILIG).encode('ascii'),
        # Een é in de adresbalk gaat als %C3%A9 over de lijn, zoals een browser
        # het stuurt; zonder dat las de app café als cafÃ©.
        'query_string': quote(query, safe=_QUERY_VEILIG).encode('ascii'),
        'root_path': '',
        'headers': headers,
        'client': ('127.0.0.1', 50000),
        'server': ('localhost', 8000),
        'state': dict(_state),
    }
    uit = {'status': None, 'headers': [], 'body': b''}
    gelezen = False

    async def receive():
        nonlocal gelezen
        if not gelezen:
            gelezen = True
            return {'type': 'http.request', 'body': body, 'more_body': False}
        # Zoals een client die wacht op het antwoord: geen disconnect.
        await asyncio.Event().wait()

    async def send(bericht):
        if bericht['type'] == 'http.response.start':
            uit['status'] = bericht['status']
            uit['headers'] = [[k.decode('latin-1'), w.decode('latin-1')] for k, w in bericht.get('headers', [])]
        elif bericht['type'] == 'http.response.body':
            uit['body'] += bytes(bericht.get('body', b''))

    begin = time.perf_counter()
    fout = None
    afgebroken = False
    try:
        await asyncio.wait_for(_app(scope, receive, send), TIJDGRENS)
    except asyncio.TimeoutError:
        afgebroken = True
    except (Exception, SystemExit, asyncio.CancelledError) as e:
        # Ook sys.exit() in een endpoint: de server van de leerling stopt er
        # op zijn eigen computer mee, hier is het een fout van dit verzoek.
        fout = _fout_van(e)
    ms = round((time.perf_counter() - begin) * 1000)

    if uit['status'] is None:
        if afgebroken:
            uit['status'] = 504
            uit['headers'] = [['content-type', 'text/plain; charset=utf-8']]
            uit['body'] = b'Geen antwoord binnen %d seconden.' % TIJDGRENS
        else:
            # De app viel om voordat hij iets stuurde: uvicorn antwoordt dan zelf.
            uit['status'] = 500
            uit['headers'] = [['content-type', 'text/plain; charset=utf-8']]
            uit['body'] = b'Internal Server Error'
    soort = next((w for k, w in uit['headers'] if k.lower() == 'content-type'), '')
    antwoord = {'status': uit['status'], 'headers': uit['headers'], 'ms': ms, 'bytes': len(uit['body'])}
    if not uit['body'] or soort.startswith(_TEKST) or '+json' in soort:
        antwoord['tekst'] = uit['body'].decode('utf-8', 'replace')
    else:
        antwoord['base64'] = base64.b64encode(uit['body']).decode()
    if fout:
        antwoord['fout'] = fout
    if afgebroken:
        # Een stream die doorloopt: wat er tot nu toe kwam, staat in de body.
        antwoord['afgebroken'] = TIJDGRENS
    return json.dumps(antwoord)
`;

/**
 * Zet de hulpmodule in sys.modules. Mag vaker draaien: een module die er al
 * staat, blijft (met de app die erin loopt).
 */
export const INSTALLEER = `
import sys as _sys, types as _types
if ${JSON.stringify(MODULE)} not in _sys.modules:
    _m = _types.ModuleType(${JSON.stringify(MODULE)})
    exec(compile(${JSON.stringify(BRON)}, '<coderius-fastapi>', 'exec'), _m.__dict__)
    _sys.modules[${JSON.stringify(MODULE)}] = _m
    del _m
del _sys, _types
`;

/**
 * Na het laden: importeert wat de runner belooft. Een wheel die niet aankwam,
 * valt hier om in plaats van later, bij de leerling.
 */
export const CONTROLE =
  'import fastapi, jinja2, pydantic, sqlite3, starlette, python_multipart, sqlitedict';

/** Na het startbestand, in zijn globals: zoek de app en start hem. Geeft JSON. */
export const START = `await __import__(${JSON.stringify(MODULE)}).start(globals())`;

/**
 * Stopt de app: vóór elke run, en als de runner sluit. Geeft JSON: de fout
 * van de shutdown van de app, of null.
 */
export const STOP = `await __import__(${JSON.stringify(MODULE)}).stop()`;

/**
 * Eén verzoek; `verzoek` is het verzoek als JSON. Geeft het antwoord als
 * JSON, of {"geen_app": true} als er geen app draait.
 */
export function verzoekCode(verzoek: string): string {
  return `await __import__(${JSON.stringify(MODULE)}).verzoek(${JSON.stringify(verzoek)})`;
}
