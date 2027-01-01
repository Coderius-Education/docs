// Een script als tweede bezoeker. In de route Veiligheid van Fullstack draait
// de leerling een script met httpx in een tweede terminal, terwijl zijn server
// loopt: het script klopt aan bij http://127.0.0.1:8000, zoals een bezoeker
// die geen browser gebruikt. In de editor is er geen poort en geen tweede
// terminal: de app draait in dezelfde Pyodide (server.ts). Deze module laat
// httpx een verzoek naar 127.0.0.1:8000 of localhost:8000 aan die app geven,
// en weigert elk ander adres. Zo draait de code uit de les ongewijzigd.
//
// Op het antwoord wachten kan op twee manieren:
// - met JSPI (Chrome en Edge vanaf 137): run_sync wacht op verzoek() van de
//   runner, met zijn tijdgrens en achtergrondtaken, net als het paneel;
// - zonder JSPI (Safari, node): de coroutine van de app afdraaien zonder lus.
//   Dat gaat zolang de app nergens echt hoeft te wachten (een asyncio.sleep,
//   een stream); dan zegt een melding dat het in Chrome of Edge wel kan.
//
// fastapi-in-pyodide.test.ts en veiligheid-in-pyodide.test.ts draaien dit met
// de echte Pyodide; de weg met JSPI is in Chromium nagespeeld.

import { MODULE } from './server';

/** De naam waaronder de brug in sys.modules staat. */
export const BEZOEKER_MODULE = '_coderius_bezoeker';

/**
 * Wat de editor zegt als een script de app niet vindt. Pas op het moment dat
 * het script aanklopt: een script dat de app niet nodig heeft (maak_hash.py,
 * lees_sessies.py), kreeg de melding eerst ook, terwijl de les zegt dat de
 * server er niet voor hoeft te draaien.
 */
export const GEEN_APP_VOOR_SCRIPT =
  'Je app draait niet: druk eerst op Uitvoeren. Zonder app krijgt je script geen verbinding.';

const BRON = `
import asyncio, base64, contextlib, http, json, sys
from urllib.parse import quote, unquote

import httpx

import ${MODULE} as _server

try:
    from pyodide.ffi import can_run_sync, run_sync
except ImportError:
    def can_run_sync():
        return False

HOSTS = {'127.0.0.1', 'localhost'}
POORT = 8000

# Wat de app print terwijl hij een verzoek van een script beantwoordt. None
# laat het staan waar het staat (de editor: in de uitvoer, zoals een verzoek
# uit het paneel); een test zet hier iets met write().
server_uit = None

# Na elk verzoek: een functie die JSON krijgt met methode, pad, status, en de
# fout en de nieuwe databases als die er zijn. De editor zet er de logregel
# van in de uitvoer, zoals bij een verzoek uit het paneel.
meld = None

# Een functie die True geeft als de leerling op Stop drukte. Het volgende
# verzoek van het script stopt dan met KeyboardInterrupt, zoals Ctrl+C.
gestopt = None
# Wordt aangeroepen als het script aanklopt terwijl er geen app draait.
geen_app = None

# Hoe de verzoeken gingen: voor de tests.
gebruikt = {'run_sync': 0, 'zonder_lus': 0}

# True zolang een script naast de app draait (runFile). Alleen dan gaat httpx
# naar de app. De brug zit in de Pyodide die elke editor op de pagina deelt:
# een endpoint of een gewoon Python-project dat een site op internet vraagt,
# kreeg anders na het eerste FastAPI-project de melding van de editor.
actief = False


def _zonder_lus(aw):
    """Draai een awaitable af zonder event loop. Faalt als hij echt moet wachten."""
    gen = aw.__await__()
    try:
        x = gen.send(None)
        while True:
            # asyncio.sleep(0) geeft None: gewoon door.
            if x is not None:
                if not (hasattr(x, 'done') and x.done()):
                    fout = RuntimeError(
                        'Je app wacht bij dit verzoek ergens op (asyncio.sleep, een stream of een taak). '
                        'Daar kan een script in deze browser niet op wachten. In Chrome en Edge kan het wel.'
                    )
                    fout._moet_wachten = True
                    raise fout
                # Een future die al klaar is: Future.__await__ wil het
                # vlaggetje terug, zoals een Task het zou zetten.
                x._asyncio_future_blocking = False
            x = gen.send(None)
    except StopIteration as s:
        return s.value
    finally:
        gen.close()


def _scope(methode, pad, headers, body):
    pad_, _, query = pad.partition('?')
    namen = {k for k, _ in headers}
    if b'host' not in namen:
        headers.append((b'host', b'127.0.0.1:8000'))
    if body and b'content-length' not in namen:
        headers.append((b'content-length', str(len(body)).encode()))
    return {
        'type': 'http',
        'asgi': {'version': '3.0', 'spec_version': '2.3'},
        'http_version': '1.1',
        'method': methode,
        'scheme': 'http',
        'path': unquote(pad_),
        'raw_path': quote(pad_, safe=_server._QUERY_VEILIG).encode('ascii'),
        'query_string': quote(query, safe=_server._QUERY_VEILIG).encode('ascii'),
        'root_path': '',
        'headers': headers,
        'client': ('127.0.0.1', 50000),
        'server': ('127.0.0.1', 8000),
        'state': dict(_server._state),
    }


def _verzoek_zonder_lus(methode, pad, headers, body):
    """Geeft (status, headers, body, fout)."""
    uit = {'status': None, 'headers': [], 'body': b''}
    gelezen = False

    async def receive():
        nonlocal gelezen
        if not gelezen:
            gelezen = True
            return {'type': 'http.request', 'body': body, 'more_body': False}
        await asyncio.Event().wait()

    async def send(bericht):
        if bericht['type'] == 'http.response.start':
            uit['status'] = bericht['status']
            uit['headers'] = list(bericht.get('headers', []))
        elif bericht['type'] == 'http.response.body':
            uit['body'] += bytes(bericht.get('body', b''))

    fout = None
    try:
        gestopt_ = _zonder_lus(_server._roep(_server._app, _scope(methode, pad, headers, body), receive, send))
        if gestopt_ is not None:
            fout = _server._fout_van(gestopt_)
    except (Exception, _server.Afgebroken) as e:
        # Geen 500 van de app: het ligt aan de browser, en het script krijgt
        # de fout zelf, met de uitleg erbij. Hij heet RuntimeError: dat leest
        # de leerling in zijn uitvoer.
        if getattr(e, '_moet_wachten', False):
            raise
        fout = _server._fout_van(e)
    if uit['status'] is None:
        return 500, [(b'content-type', b'text/plain; charset=utf-8')], b'Internal Server Error', fout
    return uit['status'], uit['headers'], uit['body'], fout


_van_de_app = {}


def scheid(projectmap):
    """Vóór een script: de modules van het project die de app laadde, opzij.

    Thuis draait een script in een eigen proces, en importeert het een
    hulpbestand zoals het nu is, ook als de app een oudere versie draait. Hier
    is er één Python: zonder dit kreeg het script de oude versie uit de cache.
    """
    import importlib
    _van_de_app.clear()
    for naam, mod in list(sys.modules.items()):
        if naam != '__main__' and (getattr(mod, '__file__', None) or '').startswith(projectmap + '/'):
            _van_de_app[naam] = sys.modules.pop(naam)
    importlib.invalidate_caches()


def herstel(projectmap):
    """Na een script: wat het script laadde weg, en de modules van de app terug."""
    for naam, mod in list(sys.modules.items()):
        if naam != '__main__' and (getattr(mod, '__file__', None) or '').startswith(projectmap + '/'):
            del sys.modules[naam]
    sys.modules.update(_van_de_app)
    _van_de_app.clear()


def _verzoek_json(methode, pad, headers, body):
    """Het verzoek voor verzoek() van de runner: de body als base64, en het antwoord als bytes."""
    return json.dumps({
        'methode': methode,
        'pad': pad,
        'headers': [[k.decode('latin-1'), w.decode('latin-1')] for k, w in headers],
        'body_b64': base64.b64encode(body).decode(),
        'ruw': True,
    })


def _uit_json(a):
    """Het antwoord van verzoek() als (status, headers, body, fout)."""
    inhoud = base64.b64decode(a.get('base64', ''))
    return a['status'], [(k.encode('latin-1'), w.encode('latin-1')) for k, w in a['headers']], inhoud, a.get('fout')


def _naar_de_app(request):
    if gestopt is not None and gestopt():
        raise KeyboardInterrupt('Gestopt')
    if _server._app is None:
        # Zoals op de eigen computer als de server niet draait.
        if geen_app is not None:
            geen_app()
        raise httpx.ConnectError('[Errno 111] Connection refused', request=request)
    pad = request.url.raw_path.decode('ascii')
    body = request.read()
    headers = [(k.lower(), w) for k, w in request.headers.raw]
    omleiding = contextlib.redirect_stdout(server_uit) if server_uit is not None else contextlib.nullcontext()
    fouten = contextlib.redirect_stderr(server_uit) if server_uit is not None else contextlib.nullcontext()
    databases = []
    afgebroken = None
    with omleiding, fouten:
        if can_run_sync():
            gebruikt['run_sync'] += 1
            a = json.loads(run_sync(_server.verzoek(_verzoek_json(request.method, pad, headers, body))))
            status, kop, inhoud, fout = _uit_json(a)
            databases = a.get('databases', [])
            afgebroken = a.get('afgebroken')
        else:
            gebruikt['zonder_lus'] += 1
            status, kop, inhoud, fout = _verzoek_zonder_lus(request.method, pad, headers, body)
            databases = _server._nieuwe_databases()
    if meld is not None:
        meld(json.dumps({
            'methode': request.method,
            'pad': pad,
            'status': status,
            'fout': fout,
            'databases': databases,
            'afgebroken': afgebroken,
        }))
    elif fout is not None:
        print(fout['tekst'], file=sys.stderr)
    # Een stream, geen content: dan meet httpx zelf de tijd (antwoord.elapsed).
    return httpx.Response(status, headers=kop, stream=httpx.ByteStream(inhoud), request=request)


def _waarom_niet(url):
    """Waarom een adres niet bij de app komt, in een zin; None als het wel kan."""
    host = (url.host or '').rstrip('.')
    if not host:
        return 'Zet http:// voor het adres: http://127.0.0.1:8000/'
    if host not in HOSTS:
        return 'Vanuit de editor bereik je alleen je eigen app op http://127.0.0.1:8000, niet %s.' % host
    if url.scheme != 'http':
        return 'Je app spreekt hier http, geen %s: gebruik http://127.0.0.1:8000/' % url.scheme
    poort = url.port or 80
    if poort != POORT:
        return 'Je app luistert op poort %d, niet op poort %d: gebruik http://127.0.0.1:8000/' % (POORT, poort)
    return None


_origineel = httpx.HTTPTransport.handle_request


def _handle_request(self, request):
    if not actief:
        return _origineel(self, request)
    waarom = _waarom_niet(request.url)
    if waarom is None:
        return _naar_de_app(request)
    raise httpx.ConnectError(waarom, request=request)


httpx.HTTPTransport.handle_request = _handle_request
`;

/** Zet de brug in sys.modules (na server.ts). Mag vaker draaien. */
export const INSTALLEER_BEZOEKER = `
import sys as _sys, types as _types
if ${JSON.stringify(BEZOEKER_MODULE)} not in _sys.modules:
    _m = _types.ModuleType(${JSON.stringify(BEZOEKER_MODULE)})
    exec(compile(${JSON.stringify(BRON)}, '<coderius-bezoeker>', 'exec'), _m.__dict__)
    _sys.modules[${JSON.stringify(BEZOEKER_MODULE)}] = _m
    del _m
del _sys, _types
`;

/** Draait er een app? Geeft True of False. */
export const DRAAIT_APP = `__import__(${JSON.stringify(MODULE)})._app is not None`;
