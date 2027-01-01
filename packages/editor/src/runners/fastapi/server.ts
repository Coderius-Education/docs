// De Python-kant van de FastAPI-runner. In de browser is er geen server en
// geen poort: de editor roept de app van de leerling zelf aan, zoals uvicorn
// dat doet (ASGI: een scope, receive en send), en geeft het antwoord terug als
// JSON. fastapi-in-pyodide.test.ts draait dit met de echte Pyodide en de
// wheels van de IDE.

/**
 * De bestandsnaam voor wat de editor zelf in Python draait terwijl de bewaking
 * aan staat. Zonder heet het <exec>, net als main.py, en dan brak bewaking.ts
 * ook het werk van de editor af. Elke keer een nieuw object: Pyodide zet er zelf
 * `globals` in.
 */
export const vanDeEditor = () => ({ filename: '<coderius-editor>' });

/** De naam waaronder de hulpmodule in sys.modules staat. */
export const MODULE = '_coderius_fastapi';

/** De pakketten die de runner laadt (uit <baseUrl>pyodide/, zie haal:wheels van de IDE). */
export const PAKKETTEN = [
  'fastapi',
  'sqlite3',
  // Een script als tweede bezoeker (bezoeker.ts); fastapi hangt er ook van af.
  'httpx',
];

/**
 * Pakketten voor de route Veiligheid van Fullstack: wachtwoorden met Argon2,
 * en waar limits (van slowapi) van afhangt. Ze laden met de rest, maar een
 * die niet aankomt (een schoolnetwerk dat één bestand tegenhoudt), houdt
 * FastAPI niet tegen: een project dat ze niet gebruikt, start gewoon, en een
 * project dat ze wel gebruikt, krijgt een ModuleNotFoundError bij zijn import.
 */
export const PAKKETTEN_VEILIGHEID = ['argon2-cffi', 'deprecated', 'packaging'];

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

/** Van PyPI, voor de route Veiligheid: een limiet op een endpoint (@limiter.limit). Niet nodig om te starten. */
export const EXTRA_VEILIGHEID = [
  'slowapi-0.1.10-py3-none-any.whl',
  'limits-5.8.0-py3-none-any.whl',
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
import asyncio, base64, json, os, signal, sys, time, traceback, types, warnings
from urllib.parse import quote, unquote

# Pyodide kent geen threads. Starlette draait een gewone def-endpoint, een
# gewone dependency en het lezen van een bestand in een threadpool
# (anyio.to_thread.run_sync), en dat gaf "can't start new thread" bij elk
# endpoint zonder async. Hier draait zo'n functie direct.
import anyio.to_thread

async def _direct(func, *args, **kwargs):
    # Eerst de beurt aan de lus. Een StreamingResponse met een gewone
    # generator (def, met time.sleep erin) kwam hier anders nooit meer uit:
    # de tijdgrens van een verzoek kan alleen afgaan als de lus aan de beurt
    # komt.
    await asyncio.sleep(0)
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

# slowapi bewaart zijn tellers in limits, en dat ruimt verlopen tellers op met
# een threading.Timer: een endpoint met @limiter.limit gaf "can't start new
# thread". get() van limits gooit een verlopen teller zelf al weg; deze timer
# ruimt dus direct op, zonder thread.
try:
    import limits.storage.memory as _limits_geheugen
except ImportError:
    _limits_geheugen = None

if _limits_geheugen is not None:
    import threading

    class _Timer:
        def __init__(self, interval, functie):
            self.functie = functie

        def start(self):
            self.functie()

        def is_alive(self):
            return False

        def cancel(self):
            pass

    _limits_geheugen.threading = types.SimpleNamespace(Timer=_Timer, RLock=threading.RLock)


# De oude schrijfwijze van TemplateResponse (eerst de naam, de request in de
# context) werkt in de Starlette van de editor nog, met een waarschuwing die
# Python buiten __main__ niet toont. Een nieuwere FastAPI geeft er een fout op,
# en de les belooft die fout: zonder deze zin leek de oude vorm gewoon goed.
_toon_waarschuwing = warnings.showwarning

def _toon(message, category, filename, lineno, file=None, line=None):
    if 'templating' in filename and 'TemplateResponse' in str(message):
        print('Let op: dit is de oude schrijfwijze van TemplateResponse. Een nieuwere versie van FastAPI geeft hier een fout (TypeError: unhashable type: \\'dict\\'). Schrijf TemplateResponse(request, "naam.html", {...}).', file=sys.stderr)
        return
    _toon_waarschuwing(message, category, filename, lineno, file, line)

warnings.showwarning = _toon
warnings.filterwarnings('default', category=DeprecationWarning, module=r'starlette\\.templating')

_db_gemeld = set()

def _nieuwe_databases():
    """
    De SQLite-bestanden in de map van het project waar de editor nog niets
    over zei. Zo'n database staat in het geheugen van de browser: de les
    belooft dat hij er morgen nog is, en hier is hij weg na het herladen van
    de pagina.
    """
    uit = []
    for map_, _, namen in os.walk(_PROJECT):
        for naam in namen:
            pad = os.path.join(map_, naam)
            if pad in _db_gemeld:
                continue
            try:
                with open(pad, 'rb') as f:
                    kop = f.read(15)
            except OSError:
                continue
            if kop == b'SQLite format 3':
                _db_gemeld.add(pad)
                uit.append(pad[len(_PROJECT):])
    return uit

def _databases():
    """
    Alle SQLite-bestanden in de map van het project, voor het paneel. De
    bestandenlijst van de editor toont ze niet, en een les zegt soms: gooi
    gebruikers.db weg.
    """
    uit = []
    for map_, _, namen in os.walk(_PROJECT):
        for naam in sorted(namen):
            pad = os.path.join(map_, naam)
            try:
                with open(pad, 'rb') as f:
                    if f.read(15) == b'SQLite format 3':
                        uit.append(pad[len(_PROJECT):])
            except OSError:
                pass
    return uit

def gooi_weg(naam):
    """Gooit een database weg, met wat SQLite ernaast zet. Alleen in het project."""
    pad = os.path.normpath(os.path.join(_PROJECT, naam))
    if not pad.startswith(_PROJECT) or naam not in _databases():
        return False
    for extra in ('', '-journal', '-wal', '-shm'):
        try:
            os.remove(pad + extra)
        except OSError:
            pass
    _db_gemeld.discard(pad)
    return True

_app = None
_startbestand = 'main.py'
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
        gestopt = await taak
        if gestopt is not None:
            fout = _fout_van(gestopt)
    except asyncio.CancelledError:
        pass
    except BaseException as e:
        fout = _fout_van(e)
    return fout


async def _roep(app, scope, receive, send):
    """
    De app als taak. sys.exit() in de code van de leerling komt hier terug als
    waarde: een SystemExit in een taak gooit asyncio door naar de lus, en dan
    was het een losse fout in de browser in plaats van de fout van dit verzoek.
    """
    try:
        await app(scope, receive, send)
    except SystemExit as e:
        return e
    return None


def _stil(taak):
    """Leest de afloop van een taak waar niemand meer op wacht."""
    if not taak.cancelled():
        taak.exception()


async def _breek_af(taak):
    """
    Annuleert een taak en wacht er kort op. Een taak die zijn annulering
    inslikt (except: pass om een await), mag de rest niet tegenhouden: daarna
    loopt hij los verder, tot de app stopt.
    """
    taak.cancel()
    await asyncio.wait({taak}, timeout=0.5)
    if taak.done():
        _stil(taak)
    else:
        taak.add_done_callback(_stil)


def _na_antwoord(taak):
    """Een achtergrondtaak die na het antwoord omviel: de fout hoort in de uitvoer."""
    if taak.cancelled():
        return
    e = taak.exception() or taak.result()
    if e is None:
        return
    fout = _fout_van(e)
    waar = '' if fout['regel'] is None else ' op regel %s van %s' % (fout['regel'], fout['bestand'] or _startbestand)
    print('Fout in een achtergrondtaak%s\\n%s' % (waar, fout['tekst']), file=sys.stderr)


async def _start_lifespan(app):
    """Startup van de app (lifespan, on_event). Geeft de fout, of None."""
    global _loop
    inbox, uit = asyncio.Queue(), asyncio.Queue()
    scope = {'type': 'lifespan', 'asgi': {'version': '3.0', 'spec_version': '2.0'}, 'state': _state}
    taak = asyncio.ensure_future(_roep(app, scope, inbox.get, uit.put))
    await inbox.put({'type': 'lifespan.startup'})
    eerste = asyncio.ensure_future(uit.get())
    # De app zegt dat hij gestart is, of valt om voordat hij iets zegt. Met een
    # grens: een startup die niet eindigt (een while True vóór de yield, voor
    # een taak die had moeten blijven lopen) hield anders deze run en elke
    # volgende tegen, tot de pagina herladen werd.
    klaar, _ = await asyncio.wait({taak, eerste}, timeout=TIJDGRENS, return_when=asyncio.FIRST_COMPLETED)
    if not klaar:
        eerste.cancel()
        await _breek_af(taak)
        return {'tekst': 'Het opstarten van je app (startup of lifespan) was na %g seconden niet klaar. Wat moet blijven lopen, start je met asyncio.create_task(...).' % TIJDGRENS, 'bestand': None, 'regel': None, 'functie': None}
    if eerste.done() and eerste.result()['type'] == 'lifespan.startup.complete':
        _loop = (taak, inbox, uit)
        return None
    eerste.cancel()
    try:
        # Starlette meldt de fout en gooit hem daarna: zo komt de regel mee.
        gestopt = await asyncio.wait_for(taak, 2)
        if gestopt is not None:
            return _fout_van(gestopt)
    except asyncio.TimeoutError:
        return {'tekst': 'De app kon niet starten.', 'bestand': None, 'regel': None, 'functie': None}
    except BaseException as e:
        return _fout_van(e)
    return {'tekst': 'De app stopte tijdens het starten.', 'bestand': None, 'regel': None, 'functie': None}


async def start(ruimte, startbestand='main.py'):
    """Zoekt de FastAPI-app in de globals van het startbestand en start hem."""
    global _app, _startbestand
    _startbestand = startbestand
    _state.clear()
    from fastapi import FastAPI
    apps = [(naam, w) for naam, w in ruimte.items() if isinstance(w, FastAPI)]
    if not apps:
        return json.dumps({'fout': 'geen-app'})
    # Zoals fastapi dev kiest: app, dan api, dan de eerste.
    naam, app = next(((n, w) for voorkeur in ('app', 'api') for n, w in apps if n == voorkeur), apps[0])
    fout = await _start_lifespan(app)
    if fout:
        return json.dumps({'fout': 'start', 'waar': fout})
    _app = app
    # Een WebSocket staat niet in het schema, en het paneel kan er geen
    # openen: zonder melding leek het endpoint gewoon weg.
    from starlette.routing import WebSocketRoute
    websockets = [r.path for r in app.routes if isinstance(r, WebSocketRoute)]
    # Een vak als {pad:path} slikt ook schuine strepen. In het schema staat
    # het als {pad}: het paneel hoort hier welke vakken zo zijn.
    ruim = {}
    for r in app.routes:
        vakken = [n for n, c in (getattr(r, 'param_convertors', None) or {}).items() if type(c).__name__ == 'PathConvertor']
        if vakken:
            ruim[getattr(r, 'path_format', r.path)] = vakken
    try:
        schema = app.openapi()
    except Exception as e:
        return json.dumps({'naam': naam, 'schema': None, 'websockets': websockets, 'ruim': ruim, 'databases': _nieuwe_databases(), 'fout_schema': f'{type(e).__name__}: {e}'})
    beperkt = getattr(getattr(app, 'state', None), 'limiter', None) is not None
    # FastAPI(openapi_url=None): de app geeft zijn lijst niet meer. Het paneel
    # krijgt hem wel (om een formulier goed te versturen), maar toont hem niet.
    verborgen = getattr(app, 'openapi_url', '') is None
    return json.dumps({'naam': naam, 'schema': schema, 'websockets': websockets, 'ruim': ruim, 'databases': _nieuwe_databases(), 'beperkt': beperkt, 'verborgen': verborgen})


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


class Afgebroken(BaseException):
    """
    De code van de leerling rekende te lang achter elkaar door (bewaking.ts).
    Geen Exception: een except Exception in een lus ving hem anders op.
    """

# In de uitvoer heet hij Afgebroken, niet _coderius_fastapi.Afgebroken.
Afgebroken.__module__ = 'builtins'
_grens = 10

def grens(seconden):
    global _grens
    _grens = seconden

def _eigen(code):
    return code.co_filename == '<exec>' or code.co_filename.startswith(_PROJECT)

def _breek():
    raise Afgebroken('je code rekende %g seconden achter elkaar door. Staat er een lus in die nooit stopt?' % _grens)

# Een kale except: om een lange lus vangt de onderbreking zelf op, en rekent
# verder. Komt er kort na de eerste nog een, dan geeft elke volgende regel van
# de leerling de fout, ook die in de except: dan is er geen lus meer die
# doorgaat. Niet meteen zo, want een finally of een with mag eerst opruimen.
_STRENG = 4
sys.monitoring.use_tool_id(_STRENG, 'coderius')
_vorige = -1000.0

def _bij_regel(code, regel):
    if not _eigen(code):
        return sys.monitoring.DISABLE
    _breek()

sys.monitoring.register_callback(_STRENG, sys.monitoring.events.LINE, _bij_regel)

def soepel():
    """Na de onderbreking: code van de leerling mag weer gewoon draaien."""
    sys.monitoring.set_events(_STRENG, 0)

def _onderbreek(nummer, frame):
    global _vorige
    # Alleen in code van de leerling, of in wat die aanroept. De editor zelf
    # (de fout opmaken, opruimen) mag erna gewoon klaar worden.
    while frame is not None and not _eigen(frame.f_code):
        frame = frame.f_back
    if frame is None:
        return
    nu = time.perf_counter()
    if nu - _vorige < 1:
        sys.monitoring.set_events(_STRENG, sys.monitoring.events.LINE)
    _vorige = nu
    _breek()

signal.signal(signal.SIGINT, _onderbreek)


def _fout_van(e):
    """De fout en de laatste regel in de code van de leerling waar hij langs kwam."""
    # Een stream draait in een TaskGroup van anyio, en die pakt de fout in.
    while isinstance(e, BaseExceptionGroup) and len(e.exceptions) == 1:
        e = e.exceptions[0]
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
    # Een script als bezoeker (bezoeker.ts) stuurt bytes, als base64.
    body = base64.b64decode(v['body_b64']) if 'body_b64' in v else (v.get('body') or '').encode()
    headers = [(str(k).lower().encode('latin-1', 'replace'), str(w).encode('latin-1', 'replace')) for k, w in v.get('headers') or []]
    namen = {k for k, _ in headers}
    if b'host' not in namen:
        headers.append((b'host', b'localhost:8000'))
    # Wat elke browser meestuurt: request.headers["user-agent"] gaf anders
    # een KeyError, en een verplichte Header() een 422.
    if b'accept' not in namen:
        headers.append((b'accept', b'*/*'))
    if b'user-agent' not in namen:
        headers.append((b'user-agent', b'Mozilla/5.0 (Coderius Online Editor)'))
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
    # Het antwoord is compleet. De app kan daarna nog bezig zijn: een
    # BackgroundTask loopt na het antwoord, zoals op een echte server.
    compleet = asyncio.Event()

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
            if not bericht.get('more_body'):
                compleet.set()

    begin = time.perf_counter()
    fout = None
    afgebroken = False
    taak = asyncio.ensure_future(_roep(_app, scope, receive, send))
    wacht = asyncio.ensure_future(compleet.wait())
    await asyncio.wait({taak, wacht}, timeout=TIJDGRENS, return_when=asyncio.FIRST_COMPLETED)
    wacht.cancel()
    # Na het laatste stuk van het antwoord rondt de app af; een fout gooit hij
    # dan pas (Starlette stuurt eerst de 500). Twee rondes van de lus is
    # daarvoor genoeg; wat dan nog loopt, is een achtergrondtaak.
    for _ in range(2):
        if taak.done() or not compleet.is_set():
            break
        await asyncio.sleep(0)
    ms = round((time.perf_counter() - begin) * 1000)
    if taak.done():
        try:
            # Ook sys.exit() in een endpoint: de server van de leerling stopt
            # er op zijn eigen computer mee, hier is het een fout van dit verzoek.
            gestopt = taak.result()
            if gestopt is not None:
                fout = _fout_van(gestopt)
        except BaseException as e:
            fout = _fout_van(e)
    elif compleet.is_set():
        taak.add_done_callback(_na_antwoord)
    else:
        afgebroken = True
        await _breek_af(taak)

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
    if v.get('ruw'):
        # Voor een script: de bytes zoals de app ze stuurde, ook in latin-1.
        antwoord['base64'] = base64.b64encode(uit['body']).decode()
    elif not uit['body'] or soort.startswith(_TEKST) or '+json' in soort:
        antwoord['tekst'] = uit['body'].decode('utf-8', 'replace')
    else:
        try:
            # Response("hoi") heeft geen content-type: wat als tekst te lezen
            # is, toont het paneel als tekst.
            if soort:
                raise ValueError
            antwoord['tekst'] = uit['body'].decode('utf-8')
        except ValueError:
            antwoord['base64'] = base64.b64encode(uit['body']).decode()
    if fout:
        antwoord['fout'] = fout
    if afgebroken:
        # Een stream die doorloopt: wat er tot nu toe kwam, staat in de body.
        antwoord['afgebroken'] = TIJDGRENS
    databases = _nieuwe_databases()
    if databases:
        antwoord['databases'] = databases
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
  'import fastapi, jinja2, pydantic, sqlite3, starlette, python_multipart, sqlitedict, httpx';

/** De databases in het project, als JSON. */
export const DATABASES = `__import__('json').dumps(__import__(${JSON.stringify(MODULE)})._databases())`;

/** Gooit één database weg; `naam` is het pad in het project. */
export const gooiWegCode = (naam: string): string =>
  `__import__(${JSON.stringify(MODULE)}).gooi_weg(${JSON.stringify(naam)})`;

/** Na het startbestand, in zijn globals: zoek de app en start hem. Geeft JSON. */
export const START = `await __import__(${JSON.stringify(MODULE)}).start(globals())`;

/** Hetzelfde, met de naam van het startbestand voor een melding. */
export const startCode = (startbestand: string): string =>
  `await __import__(${JSON.stringify(MODULE)}).start(globals(), ${JSON.stringify(startbestand)})`;

/**
 * Na het stoppen, als de globals van de vorige app los zijn: ruim op wat in
 * een kring zat (app, endpoint, globals). Een database die bovenaan main.py
 * open stond, hield anders zijn verbinding en zijn slot tot de garbage
 * collector toevallig langskwam: het eerste verzoek na Uitvoeren wachtte vijf
 * seconden en gaf "database is locked".
 */
export const OPRUIMEN = 'import gc as _gc\n_gc.collect()\ndel _gc';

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
