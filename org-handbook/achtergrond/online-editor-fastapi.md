# De Online Editor: FastAPI

Achtergrond bij de root-`CLAUDE.md`: waarom een regel er is, wat er gemeten is en wat
eerder misging. De regels zelf staan daar.

## Python met FastAPI in de Online Editor

De opdrachtgever vroeg om een speeltuin voor FastAPI zoals die van
fastapiinteractive.com, als extra soort project in de IDE (december 2026). Die
site was vanuit de sessie niet te openen; dit is een eigen ontwerp. Het
projecttype heet Python met FastAPI (runner `fastapi`, sjabloon
`fastapi-api`, `packages/editor/src/runners/fastapi/`). In de browser is er
geen server en geen poort: Uitvoeren draait `main.py` in de Pyodide van de
editor en zoekt de app erin, en het paneel API stuurt verzoeken naar die app
zoals uvicorn dat doet (ASGI: scope, receive, send; `server.ts`). Opnieuw
uitvoeren is de server opnieuw starten.

- **Het paneel** (`Paneel.tsx`, logica in `verzoek.ts`): een adresbalk met de
  methode, de endpoints uit het OpenAPI-schema van de app, de parameters van
  het gekozen endpoint (Zet erbij voor een query-parameter), een body als
  JSON, en het antwoord met de statuscode en zijn naam, de headers en de
  body. Het adres is de waarheid, zoals in een browser: een endpoint kiezen
  vult het in, en `http://localhost:8000/boeken` uit een les is hetzelfde als
  `/boeken`. Na de eerste run gaat het eerste endpoint meteen als het een GET
  is; opnieuw uitvoeren herhaalt een GET (zoals herladen) en maakt een ander
  antwoord leeg.
- **Een HTML-antwoord is een pagina** (`pagina.ts`), in een iframe in een
  zandbak zonder `allow-same-origin`. Zo'n iframe heeft geen adres: de editor
  haalt de stylesheets, scripts en plaatjes van de app zelf op en zet ze in de
  pagina (ook wat een stylesheet met `url(...)` haalt), en een script in de
  pagina meldt elke klik op een link, elk formulier (ook `form.submit()`) en
  elke `fetch` aan de editor, die het verzoek naar de app stuurt. Een klik
  volgt een redirect, zoals een browser; de knop Verstuur laat hem zien, met
  Ga erheen. Wat vastligt, elk met een test:
  - **Een script van de app blijft een script met een `src`** (een
    data-adres). Als tekst in de pagina deed `defer` niets, en draaide het
    script uit de `<head>` vóór de `<body>` er was: precies de fout die de les
    van Fullstack belooft zónder `defer`.
  - **Elk antwoord krijgt een nieuw iframe**, ook met dezelfde HTML. Een
    pagina die haar gegevens met `fetch` haalt, liet na opnieuw uitvoeren
    anders de gegevens van de vorige server staan.
  - **Elke pagina heeft een eigen token.** Een `fetch` van de vorige pagina
    (een `setInterval` die nog liep) kreeg anders zijn antwoord in de nieuwe.
  - **De pagina heeft een `<base>` op `http://localhost:8000`**: een relatief
    adres in een script wijst dan niet naar de site van de editor.
  - **`fetch` geeft door wat een browser stuurt**: tekst, `URLSearchParams`,
    `FormData` zonder bestand, een `Request`; een plaatje komt terug als
    bytes, en 204 en 205 zonder body.
  - **De pagina heeft een adres** (`metLocatie` in `pagina.ts`). In een
    zandbak is `location` `about:srcdoc` en niet te vervangen; de editor
    schrijft `location` in de scripts van de app (en in een `onclick`) om
    naar een object met het adres bij de app. `location.search` geeft zo de
    query (de link `?bericht=` uit de les over DOM-XSS), en `location.href =
    …`, `assign` en `reload` gaan naar de app zoals een klik. Een script dat
    later in de pagina komt (een fragment van htmx), houdt de echte location.
  - **XMLHttpRequest gaat via dezelfde weg als `fetch`** (`NepXHR`): htmx
    gebruikt XHR. Het viel eerst al bij het laden om (`new URL(…,
    window.origin)` met de oorsprong `null`), en `hx-post` deed daarna stil
    niets. `history.pushState` met een adres van de app verandert alleen het
    adres van de pagina. `pagina-script.test.ts` draait de pagina met htmx in
    jsdom; in Chromium nagespeeld met de lessen van XSS (htmx, `?bericht=`).
- **Pyodide kent geen threads.** Starlette draait een endpoint zonder `async`,
  een gewone dependency en het lezen van een bestand in een threadpool; elk
  zo'n endpoint gaf "can't start new thread". `server.ts` laat
  `anyio.to_thread.run_sync` de functie direct draaien. Een `TestClient` werkt
  niet.
- **uvicorn is een lege module**: `uvicorn.run(app)` in `main.py` is geen
  fout. De lifespan van de app (startup en shutdown) draait bij elke start.
- **Een fout in een endpoint** geeft 500, met in de uitvoer de regel in de
  code van de leerling ("Fout op regel 36 van main.py (in kapot)"), ook bij
  `sys.exit()` en bij een startup of shutdown die omvalt. Elk verzoek staat
  in de uitvoer zoals in de terminal van `fastapi dev`.
- **Een verzoek krijgt tien seconden** (`TIJDGRENS` in `server.ts`). Er is
  één Python, en alles wacht op zijn beurt: een stream zonder eind of een
  `sleep` van een uur hield elk volgend verzoek en elke run tegen, tot de
  pagina herladen werd. Daarna antwoordt de editor 504, of toont hij wat de
  stream tot dan toe stuurde.
- **Uitvoeren stopt eerst de oude app**: de shutdown van zijn lifespan, en de
  taken die hij startte (`asyncio.create_task`); die liepen anders door, bij
  elke run een meer. Daarna draait de nieuwe `main.py`. De globals van de app
  blijven een module `__main__` zolang hij draait: met de echte terug faalde
  `pickle` in een endpoint op een klasse uit `main.py`, en sqlitedict pickelt
  elke waarde.
- **Het paneel begint leeg bij een ander project of een andere runner**
  (`reset` van `useRunSession`, en de versie van een run telt over alle
  runners heen). Het toonde anders de endpoints van het vorige project.
- **Een wheel die niet aankomt, is een fout bij het laden**: `loadPackage`
  gooit daar niet, dus de runner importeert na het laden wat hij belooft
  (`CONTROLE`). Anders zei de uitvoer bij elke run dat de editor het pakket
  niet kent.
- **De wheels** (fastapi, starlette, pydantic, jinja2, sqlite3 en wat erbij
  hoort, 4,7 MB met de twee pakketten van PyPI; met wat de route Veiligheid
  erbij nodig heeft 5,2 MB) staan in `static/pyodide/` van
  de IDE, uit `haal:wheels`. Een derde daarvan is ssl met OpenSSL, alleen
  omdat anyio het bovenaan importeert.
  Daarbij is één zip: libopenssl, een gedeelde bibliotheek waar ssl van
  afhangt, en anyio van ssl. De lock noemt een afhankelijkheid soms anders dan
  het pakket (`pydantic_core` en `pydantic-core`); het ophaalscript en
  `pyodide-kopie.test.ts` maken de namen gelijk, zoals Pyodide zelf. De
  runner laadt de pakketten pas bij de eerste run van zo'n project. Waar de
  CDN van Pyodide dicht is: pak de wheels uit de distributie bij de release
  op GitHub (`pyodide-<versie>.tar.bz2`), serveer die map lokaal en geef
  `haal:wheels` het adres met `--basis`; de checksums uit de lock gelden dan
  ook.
- **Twee pakketten komen van PyPI** (en voor Veiligheid nog twee, zie Een
  script als tweede bezoeker): python-multipart (zonder dat weigert
  FastAPI een endpoint met `Form` al bij het starten) en sqlitedict, de
  database van de cursus Fullstack. Ze staan niet in de lock van Pyodide. De
  IDE noemt ze in `pyodide-pypi.json` met versie, bestandsnaam en sha256;
  `haal:wheels` haalt ze bij PyPI en legt ze tegen die sha256, en
  `pyodide-kopie.test.ts` doet dat opnieuw. Een nieuwe versie is een bewuste
  wijziging van dat bestand en van `EXTRA` in `server.ts` (een test houdt de
  twee gelijk); Dependabot ziet ze niet. Van sqlitedict heeft PyPI alleen de
  bron: het script haalt `sqlitedict.py` en de licentie eruit. Een `.tar.gz`
  naast de wheels kan niet, want de service worker, de compressie en de
  vingerafdruk van de build lezen elke `.gz` als de kopie van een ander
  bestand. De runner haalt de twee bestanden zelf op (`pyodideAdres`) en zet
  ze in site-packages.
- **sqlitedict krijgt een verbinding zonder thread.** Het pakket houdt zijn
  database in een eigen thread en praat ermee via een wachtrij; in Pyodide
  gaf `SqliteDict(...)` "can't start new thread". `server.ts` zet een
  verbinding in de plaats die hetzelfde werk direct doet (`_Direct`); de
  klasse `SqliteDict` zelf is die van het pakket. De database is een bestand
  in het geheugen van Pyodide: hij overleeft Uitvoeren, en is weg na het
  herladen van de pagina.
- **Een endpoint met `Form`** heeft in het paneel een body met één veld per
  regel (`naam=Sam`); de waarden gaan gecodeerd mee, zoals een browser ze
  stuurt. Een formulier met POST in een pagina komt zo ook bij de app uit.
- **Wat niet kan**: een bestand uploaden (het paneel en de pagina sturen geen
  multipart), WebSockets, een synchrone XMLHttpRequest, pip, en een pakket
  dat niet
  in de lock of in `pyodide-pypi.json` staat. `browserHint` zegt het bij de
  fout, in plaats van "pip install".

**Wat er misgaat, kost geen werk en geen herladen** (december 2026, op een
vraag van de opdrachtgever naar de betrouwbaarheid). Elk punt is in Chromium
nagespeeld op de gebouwde IDE, vóór en na de reparatie:

- **Twee tabbladen met hetzelfde project** (`ProjectEditor/bewaarder.ts`, voor
  elk soort project). Een oud tabblad schreef bij sluiten of wisselen zijn
  versie over nieuw werk heen, ook als daar niets veranderd was. Nu slaat een
  tabblad alleen op wat er veranderd is, neemt het bij terugkomst de nieuwere
  versie over, en komt werk dat in allebei getypt is in een kopie ("(2)") met
  een melding. Een versie is `updatedAt`; wie een project buiten de editor om
  in de opslag zet, meldt dat met `bewaarder.geladen`.
- **Sluiten vlak na het typen**: het project gaat ook als noodkopie naar
  localStorage (`noodkopie`, `herstel`), zoals bij de oefenvelden. Kijken en
  dan schrijven in IndexedDB haalt een sluitende pagina niet altijd. De
  noodkopie komt er in de toetsaanslag zelf (een project tot 200.000 tekens),
  niet pas bij het sluiten: laadt Python dan net, dan sluit de browser de
  pagina zonder op haar te wachten. Een tabblad dat al open is, pakt de
  noodkopie van een sluitend tabblad op via het `storage`-event. Opslaan ruimt
  alleen een noodkopie op die het kent en die niet nieuwer is. Gemeten rond het
  automatische opslaan, terwijl Python laadt: 1 van de 217 keer was de laatste
  wijziging toch weg; die ene is niet verklaard.
- **Een project verwijderen gaat via `bewaarder.verwijder`**, niet met
  `deleteProject` alleen: dat neemt de noodkopie mee, wacht op een opslag die
  nog loopt en laat de editor het project niet terugschrijven. Tot januari 2027
  bleef de noodkopie staan als het laatste opslaan mislukt was, en stond het
  verwijderde project er na herladen weer.
- **Een bestand en een map hebben nooit dezelfde naam** (`plekBezet` in
  `paths.ts`, bij maken, hernoemen en uploaden). Wie eerst een bestand
  `templates` maakte en daarna `templates/index.html`, kreeg bij Uitvoeren
  alleen "[object Object]": een fout van het bestandssysteem van Pyodide heeft
  geen tekst. Een ouder project kan het nog hebben; `controleerNamen` in
  `runners/python/project.ts` zegt dan wat er mis is.
- **Uitvoeren slaat eerst op**, en wacht daar hoogstens anderhalve seconde op.
  Lukt opslaan niet, dan staat er "Niet opgeslagen" in de balk en komt er één
  venster dat Downloaden (.zip) noemt.
- **Een lus die nooit stopt, wordt na tien seconden een gewone fout**
  (`runners/fastapi/bewaking.ts`; een script naast de app krijgt er zestig,
  want `meten.py` uit Wachtwoorden rekent op een trage laptop twintig). Pyodide
  kijkt zelf af en toe in de buffer van `setInterruptBuffer`; die is hier een
  object dat op de klok kijkt, en dat kost 5%. De tijd telt alleen wat achter
  elkaar rekent: na elke `await` begint hij opnieuw. Vangt een kale `except:`
  de onderbreking op, dan geeft bij de tweede elke volgende regel de fout
  (`_onderbreek` in `server.ts`). Wat de editor zelf in Python draait, heet
  `vanDeEditor()` en niet `<exec>`, anders brak de bewaking dat ook af; geef
  het elke keer een nieuw object, want Pyodide zet er `globals` in. Alleen voor
  FastAPI: een Python-project met een zware berekening mag doorrekenen, en een
  `time.sleep(60)` onderbreekt dit niet.
- **Een bestand dat niet aankomt bij het laden.** Pyodide vangt een gemiste
  wasm zelf op en antwoordt dan nooit meer; `getPyodide` kijkt daarom mee
  (`metWasmFout`, voor elke cursus met die lader). En `loadPackage` noemt een
  pakket geladen als een afhankelijkheid miste, en vraagt die daarna nooit meer
  op: `runners/python/wheels.ts` vraagt bij zijn eigen naam wat er mist, twee
  keer per poging (ook voor scikit-learn). Nog eens Uitvoeren is dus genoeg.
- **FastAPI laadt zodra de code in beeld is** (`laadVooraf`,
  `ProjectEditor/laadVooraf.ts`), niet bij de eerste klik. Een klik tijdens het
  laden wacht op dezelfde keer laden. Vijf seconden na het openen draait de app
  0,2 s na de klik (was 4,5 s); op een kwart van de snelheid en 20 Mbit na
  vijftien seconden 5 s in plaats van 15 tot 17 s.

Bekend en niet opgelost: laadt Monaco niet, of weigert de browser IndexedDB,
dan blijft "Editor laden…" of "Projecten laden…" staan; 30.000 regels uitvoer
kosten vier seconden; en een database van de app is weg na het herladen.

**Een project uit een link** (december 2026). "Open in de editor" onder een
hele app in fullstack (zie `sites/informatica/fullstack/CLAUDE.md`) opent de
IDE met een project in het #-deel (`#project=`, base64 van JSON; het formaat
in `packages/shared/projectlink.js`, voor beide kanten). De editor maakt er een
project van en opent het (`ProjectEditor/uitLink.ts`), en haalt het #-deel uit
de adresbalk. Dezelfde link nog eens opent hetzelfde project, als het niet
veranderd is; anders een nieuw. Een link kan van iedereen komen: alleen een
bekende runner, paden binnen het project, een startbestand dat bestaat, en
hooguit 40 bestanden en 400.000 tekens (`projectlink.test.ts`). Niets draait
vanzelf: de leerling drukt zelf op Uitvoeren. Elke link opent in hetzelfde tabblad
(`EDITOR_TAB`, geen `_blank`): staat de editor al open, dan verandert alleen
het #-deel, en opent de editor het project zonder te herladen
(`luisterNaarLinks` in `uitLink.ts`, die eerst het open project bewaart).
Python en FastAPI blijven zo geladen: de eerste link kostte in Chromium vijf
seconden tot de app draaide, een tweede een kwart seconde. Een link kan
een ander bestand dan het startbestand openen (`open`): onder een script uit
Veiligheid opent hij het script naast de app, met de knop Draai erbij.
Een review van twee lezers (de code, en een doorloop als leerling in
Chromium) vond daarna, elk nu met een test (`projectlink.test.ts`,
`uitLink.test.ts`, `lessen.test.ts` en `voegin.test.ts` van fullstack,
`fullstack-links.test.ts`, `Paneel.test.tsx`, `FastApiRunner.test.ts`):

- **Een link met `entry: "toString"` crashte de editor bij elk volgend
  bezoek**: `in` keek ook in het prototype. Nu eigen sleutels, en een link
  opent alleen een FastAPI-project (`LINK_RUNNERS`): een web-project draait
  zijn voorbeeld meteen, en dan toonde een link van een ander willekeurige
  HTML onder de site.
- **Een bibliotheek reist bij naam** (`haal`, `BIBLIOTHEKEN`): htmx.min.js
  haalt de editor van de cursus zelf. In de XSS-reeks deed elk formulier
  anders een gewone GET.
- **Twee links vlak na elkaar gaan na elkaar, en de laatste wint**; een link
  die tijdens het laden binnenkomt, gaat voor. Een project dat een link
  opnieuw opent, komt bovenaan (herladen opende anders het vorige), en een
  nieuw project naast een veranderd project heet "(2)": twee projecten met
  dezelfde naam waren niet uit elkaar te houden.
- **Het paneel stuurt een adres dat geen endpoint is als GET**, zoals een
  adresbalk. In een project dat met een POST begon, gaf "open
  `/static/formulier.html`" een melding over JSON.
- **Het paneel toont de databases van het project, met Gooi weg**: de
  bestandenlijst toont ze niet, en de lessen van Wachtwoorden laten de
  leerling `gebruikers.db` weggooien. De uitvoer zegt waar dat kan.

Een tweede review vond, elk nu met een test:

- **`main.py` naast een script is wat CI naast zijn groene blok legt, als
  dat blok direct volgt** (`direct` in `projecten.ts`: tussen het script en
  `{/* draai: … */}` staat geen codeblok, behalve het hele bestand na de
  les). In Inlogpogingen beperken krijgen `/registreer` en `/wijzig` hun
  limiet alleen in woorden, en gaf `pogingen.py` zes keer 200 waar de les
  429 belooft. Volgt er eerst een reparatie (`zoek.py`, `dicht.py`), dan
  blijft het de stand op de plek van het script.
- **`voegin.ts` leest Python zoals Python**: een `#` in een string is geen
  commentaar, een string met drie aanhalingstekens en een decorator over
  meer regels houden hun functie bij elkaar, `try` en `except` zijn één
  stuk, een nieuwe import van dezelfde module voegt namen toe in plaats van
  de regel te vervangen, en een nieuwe functie komt vóór `if __name__`.
- **Het paneel maakt alleen van een bestand een GET**
  (`isBestandZonderEndpoint`): een naam met een extensie die geen endpoint
  is. Een POST naar `/inloggen` werd stil een GET als de app zijn
  handleiding uit had of zijn schema niet lukte.
- **Een HTML-pagina is geen bibliotheek** (`alsBibliotheek`): een server die
  bij een onbekend adres de startpagina geeft, leverde anders een
  `htmx.min.js` met HTML erin. Een bibliotheek die niet aankwam, telt niet
  mee bij het vergelijken: elke klik gaf anders een project met "(2)".
- **Een link die binnenkomt terwijl het laatste project laadt, wint ook
  daar**: de controle stond alleen vóór het laden. Die race is in node niet
  na te spelen; de controle is dezelfde als de regel ervoor.

Een tweede doorloop als leerling in Chromium vond, elk nu met een test:

- **Een adres dat de leerling typt, is een GET als hij de methode niet koos**
  (`methodeBijVerstuur`). Na Uitvoeren staat het eerste endpoint klaar, in
  Wie mag wat een POST: "open `/berichten`" gaf een melding over JSON, en
  "open `/bericht` in je browser" een 422 waar de les 405 belooft. Wat na
  Uitvoeren klaarstaat, gaat zoals het staat; een endpoint of een methode
  die de leerling zelf kiest, blijft gekozen.
- **Na een script ververst de lijst met databases** (`luister` op
  `databases`): de uitvoer zei "Weggooien kan onderaan het paneel API", en
  daar stond niets tot het volgende verzoek uit het paneel.
- **Een stuk van een script gaat mee** (`zetStukIn`, zoals
  `src/gelukt/draai.py`): `erbij`, `bovenaan` en `vervang` op
  `test_verwijderen.py` of `test_verzoeken.py`. Zonder gaf het script in
  de link van Wie mag wat twee regels waar het groene blok er vier belooft.
- **Een hele app heeft een endpoint** (`isHeleApp`). De bovenkant van
  `main.py` in CSS in een eigen bestand (de imports, `app` en `app.mount`)
  kreeg een link naar een app zonder endpoints: een 404 waar de les een
  blauwe kop belooft.

Een derde review van de code vond, elk nu met een test:

- **Een adres bij het endpoint dat klaarstaat, houdt zijn methode**
  (`klaar` in `Paneel.tsx`, `methodeBijVerstuur`): een ingevulde sleutel
  (`/bericht/17` bij DELETE) werd eerst een GET. Een klik op een endpoint is
  geen keuze voor de methode; alleen de lijst Methode is dat. Na een klik op
  een POST werd een getypt `/berichten` eerst nog een POST.
- **`voegin.ts`**: de sleutel van een functie is de regel met `def`, ook na
  een decorator over meer regels (die heette eerst `regel )`, en een stuk
  voor `/b` verving `/a`); van twee functies met dezelfde naam gaat die met
  dezelfde decorator voor; commentaar achter een import gaat niet over de
  namen heen; en een nieuwe toewijzing komt na `app = FastAPI()`, ook als
  daar een hulpfunctie boven staat.
- **`vervang` stopt bij de eerste regel op het hoogste niveau na de functie**,
  in `zetStukIn` en in `draai.py` (een lus onder een hulpfunctie ging mee
  weg), en kent `async def`. `projecten.test.ts` legt de twee naast elkaar;
  een stuk dat nergens past, staat in `nietIngevoegd`, en `lessen.test.ts`
  eist dat die lijst leeg is, zoals `draai.py` dan stopt.
- **Een bibliotheek die de eerste keer niet aankwam, geeft geen "(2)"**: ook
  in die richting telt hij niet mee, en hij komt er bij het heropenen bij.

Een derde doorloop als leerling in Chromium vond, elk nu met een test:

- **Twee blokken met dezelfde app in één les zijn één project** (`remark.ts`):
  het startbestand van een reeks en het tabblad `main.py` gaven "voorbeeld 1"
  en "voorbeeld 2", twee projecten met dezelfde server
  (`fullstack-links.test.ts`).
- **Een bestand dat de les alleen in woorden noemt, gaat niet mee.** In
  Invoer > paden stond "Maak `over.html` net zo", en `/pagina?naam=over.html`
  gaf in de editor een 500. De les toont het bestand nu, naast `home.html`.
- **"Je app draait niet" komt pas als het script aanklopt** (`geen_app` in
  `bezoeker.ts`): `maak_hash.py` en `lees_sessies.py` kregen hem ook, terwijl
  de les zegt dat de server niet hoeft te draaien.
- **Zonder lijst met endpoints zegt het paneel "Typ een adres"**, niet "Kies
  een endpoint".

Niet opgelost: XSS les 7 en 8 hebben geen link (alleen stukken), en een
uitkomst uit `AFWIJKINGEN` (een te groot of leeg veld) staat in de editor
zonder uitleg in de uitvoer.

De uitbreidingen, Afronden en Online zetten hebben geen link: daar staat
geen hele app in, alleen wat erbij komt. De leerling werkt er verder in zijn
project uit de laatste link; de doorloop deed Cookies, `/vergeet` en de
eigen 404-pagina zo met de hand, en dat werkte.

De controle van de links
(`cross-links`) slaat een fragment met `=` over, zoals `#code=` van robotica.

**Een script als tweede bezoeker** (december 2026, op een vraag van de
opdrachtgever: kan de route Veiligheid van Fullstack ook in de editor?). In die
route draait de leerling een script met `httpx` in een tweede terminal, dat
aanklopt bij `http://127.0.0.1:8000` terwijl de server loopt. In de editor
staat naast Uitvoeren de knop **Draai `bezoeker.py`** als het open bestand een
ander `.py`-bestand is dan het startbestand (`Runner.runFile`, `naastBestand`);
anders staat hij er uit, als Draai een script, zodat de leerling ziet dat hij
bestaat.
Het script draait in eigen globals naast de app, die blijft lopen.
`bezoeker.ts` laat `httpx` een verzoek naar `127.0.0.1:8000` of
`localhost:8000` aan die app geven, en weigert elk ander adres met een eigen
melding; zonder app is het `[Errno 111] Connection refused`, zoals thuis. De
code uit de les draait zo ongewijzigd: `httpx.get`, een `Client` die cookies
onthoudt en omleidingen volgt, `antwoord.elapsed`. Een verzoek van het script
staat in de uitvoer zoals een verzoek uit het paneel (`GET / → 200 OK`, met wat
de app print en de zin over de database), en een fout in de app in dezelfde
korte vorm. Wachten op het antwoord gaat
met `run_sync` van Pyodide (JSPI, Chrome en Edge vanaf 137, zoals `input()`);
zonder JSPI (node 22 en dus CI, Safari) draait de brug de coroutine van de app zelf af, wat
lukt zolang de app nergens echt wacht (een `asyncio.sleep`, een stream), en
anders zegt een melding dat het in Chrome of Edge wel kan. Wat erbij kwam:
`argon2-cffi`, `slowapi` en `limits` (van PyPI, in `pyodide-pypi.json`), en de
wheels waar die van afhangen (520 kB). Ze zijn niet nodig voor een gewoon
FastAPI-project: laden ze niet, dan start de app toch (`PAKKETTEN_VEILIGHEID`,
`EXTRA_VEILIGHEID`). limits ruimt zijn tellers op met een
`threading.Timer`, en elk endpoint met `@limiter.limit` gaf "can't start new
thread"; `server.ts` vervangt die timer, zoals de verbinding van sqlitedict.
`veiligheid-in-pyodide.test.ts` speelt de groene blokken van Veiligheid na met
`src/gelukt/draai.py` van fullstack (dezelfde markers en vergelijking) en deze
runner: 44 van de 48 kloppen. De vier andere staan in `AFWIJKINGEN` met hun
reden: Pyodide 0.29 heeft FastAPI 0.116 en Starlette 0.47, die een veld van
meer dan een megabyte nog toelaten en een leeg veld niet als ontbrekend zien,
en argon2-cffi kiest in WebAssembly `p=1` waar de les `p=4` toont. Na een
upgrade van Pyodide kan die lijst korter worden; de test eist dat hij precies
klopt. Nagespeeld in Chromium op de gebouwde IDE: een script zonder app, met
app, en met een limiet die na drie verzoeken 429 geeft. De lessen zelf zeggen
nog "tweede terminal" en "`fastapi dev`"; een variant voor de editor is niet
geschreven, en de groene blokken met de Console, App of git (twaalf) gaan in de
editor niet.

Een review van drie lezers (de code, de map naast de les, een doorloop in
Chromium) vond daarna, elk nu met een test in `FastApiRunner.test.ts` of
`Paneel.test.tsx`:

- **Na het script is de uitvoer weer van de app**: zonder `zetUitvoer` printte
  de lifespan van de app na een script in het niets.
- **Alleen de `.py`-bestanden gaan opnieuw naar Pyodide**: een `data.json` die
  de app net schreef, werd anders overschreven door de versie in de editor.
- **Is `main.py` veranderd sinds Uitvoeren, dan zegt het script dat**: het
  praat met de oude app. Een gewijzigd script zet de melding "Je code is
  veranderd" niet aan.
- **Een script in een map** (`scripts/meet.py`) importeert naast zichzelf, en
  het pad gaat er in Python weer af: `pop(0)` op de PyProxy van `sys.path`
  vanuit JavaScript haalde het laatste element weg, site-packages, en daarna
  vond `import argon2` niets meer.
- **Een fout adres zegt wat er mis is**: `http://` vergeten, een andere poort,
  `https`, een andere site. `localhost.:8000` werkt, zoals in een browser.
- **Stop werkt ook voor een script**, en een volgend script draait daarna
  gewoon.
- **Bytes komen heel aan** langs de weg met JSPI (`body_b64`, `ruw`).
- **Een app met een limiet krijgt na Uitvoeren geen verzoek vanzelf**
  (`beperkt` in het schema van de start): de herhaalde GET telde anders mee,
  en de proef van de les gaf een verzoek te vroeg 429. De balk houdt
  het adres waar de leerling was; Verstuur haalt het op.

Een tweede review van die reparaties vond, elk nu met een test:

- **Een los script maakt de app niet verouderd** (`losseScripts` in
  `ProjectEditor/verouderd.ts`): een `.py`-bestand dat geen ander bestand
  importeert. Eerst gold dat pas nadat het script gedraaid had, en zei het
  paneel bij elke wijziging aan `bezoeker.py` dat de leerling op Uitvoeren
  moest drukken; dan begonnen de tellers van de limiet opnieuw.
- **Stop staat er alleen zolang een script draait** (`naast.bezig` in
  `RunControls`). Tijdens Uitvoeren deed hij niets.
- **Een ander project stopt de app van het vorige** (`reset` van de runner,
  aangeroepen door `reset` van de sessie). Een script in project B kreeg
  anders antwoord van de app van A. Ook "Bezig…" op de knop van het script
  hoort bij de sessie (`naastRunning`) en gaat weg bij een wissel.
- **Zonder JSPI is een app die wacht geen 500**: het script krijgt de
  `RuntimeError` met de uitleg, en de uitvoer zegt geen `→ 500`.
- **Het script staat zelf ook in Pyodide**, zodat `__file__` bestaat.

Een derde review vond, elk nu met een test:

- **httpx gaat alleen naar de app zolang een script draait** (`actief` in
  `bezoeker.ts`). De brug zit in de Pyodide die elke editor op de pagina deelt:
  na het eerste FastAPI-project kreeg een gewoon Python-project dat een site
  op internet vroeg de melding "Vanuit de editor bereik je alleen je eigen
  app". Daarbuiten krijgt httpx zijn eigen transport terug.
- **Het script heeft eigen modules, zoals een eigen proces** (`scheid` en
  `herstel`): de modules van het project die de app laadde, gaan opzij zolang
  het script draait, en komen daarna terug. Een gewijzigd `hulp.py` kwam
  anders bij een tweede run van het script uit de cache, en de app kreeg de
  versie van het script.
- **"Je app is veranderd sinds Uitvoeren"** kijkt naar alles wat de app laadt
  (`isVerouderd`), niet alleen naar `main.py`.
- **`losseScripts` kent `from routers import boeken`, `from . import hulp`
  en `__init__.py`**, en een los script weghalen of hernoemen zet de melding
  "Je code is veranderd" ook niet aan.
- **Een bestand dat alleen via een script in Pyodide kwam, ruimt Uitvoeren
  op** (`onthoudGeschreven`).
- **Een verzoek van een script dat de tijdgrens haalt, zegt dat**
  (`afgebrokenZin`), zoals een verzoek uit het paneel.

**Kan heel Veiligheid in de editor?** (december 2026, een doorloop van alle 64
pagina's.) Van de 263 dingen die de lessen laten doen, kan 123 zoals de tekst
het zegt, 89 anders (Uitvoeren in plaats van `fastapi dev`, Draai in plaats
van een tweede terminal, het paneel in plaats van de browser), en 29 niet; 22
andere zijn een fout die in de editor niet voorkomt (een bezette poort). De
fouten van de editor die hij vond, zijn opgelost, elk met een test: htmx en
`location` (hierboven); de pot met cookies volgt de browser (`SameSite=None`
zonder `Secure` gaat weg, `Max-Age` en `Expires` verlopen echt, en een script
kan een HttpOnly-cookie niet zetten, overschrijven of weghalen, ook niet met
`document.cookie` in de pagina); en een app met `openapi_url=None` toont in het
paneel geen endpoints meer (`verborgen`), zoals de les Handleiding uitzetten
belooft. Wat niet kan: de tabbladen App, Netwerk en Elementen (de cookies zitten
in het paneel), een privévenster en een tweede site (SameSite), een browser die
antwoord krijgt terwijl een script loopt (er is één Python; DoS), git, en `/docs` (Swagger UI haalt zijn script van
een CDN). Drie uitkomsten verschillen door de oudere FastAPI en Starlette van
Pyodide 0.29: een te groot veld, een leeg veld en een `.jinja`-template die
toch escapet; Argon2 rekent met `p=1`. De lessen zelf noemen nog `fastapi dev`,
een tweede terminal en "open in je browser".

Bekend en niet opgelost: `timeout=` van httpx telt niet (de grens van tien
seconden wel), `httpx.AsyncClient` gaat niet langs de brug, en de weg met
`run_sync` draait alleen lokaal in de tests (`/opt/node24`), want CI heeft node
22.

**Wat een doorloop als leerling vond** (december 2026; een lezer die in
Chromium de lessen van Fullstack in de editor naspeelde). Het paneel werkte,
en zei toch op een paar plekken iets wat niet klopte. Sindsdien, elk met een
test (`verzoek.test.ts`, `Paneel.test.tsx`, `FastApiRunner.test.ts`):

- **"Op dit adres staat geen endpoint" staat alleen bij de 404 van FastAPI
  zelf** (`statusUitleg` kijkt naar de body, `{"detail":"Not Found"}`). Een
  `raise HTTPException(status_code=404, detail="Boek niet gevonden")` is het
  endpoint dat doet wat de les wil laten zien; daar stond dezelfde zin bij.
  Voor 405 geldt hetzelfde.
- **Het paneel zegt als de code veranderd is sinds de laatste run**
  (`verouderd` in `RunnerHostProps`, gezet door `ProjectEditorImpl`): "Je
  code is veranderd. Druk op Uitvoeren om de nieuwe versie te starten."
  Zonder die regel stuurde een leerling een verzoek naar een endpoint dat hij
  net schreef, en kreeg hij 404 van de oude app.
- **Een fout in een bestand dat `main.py` importeert, noemt dat bestand**
  (`foutInProject` in `PyodideProvider.ts`, ook voor een gewoon
  Python-project): "Fout op regel 4 van rekenen.py". Eerst stond er de regel
  van de import.
- **Een body die geen JSON is, krijgt een zin in het Nederlands**
  (`jsonHint`): `True`, `False` en `None`, enkele aanhalingstekens, een naam
  zonder aanhalingstekens, een komma na het laatste veld. De melding van de
  browser is Engels en telt in tekens.
- **Het adres van een andere site** (`www.google.nl`) gaat niet naar de app:
  het paneel zegt dat het alleen de eigen app bereikt (`isAndereSite`).
- **Een antwoord dat een klik in de pagina opleverde, zegt van welk verzoek
  het is** ("Dit is het antwoord op POST /gastenboek"): de adresbalk houdt
  dan nog het adres van de pagina.
- **Het antwoord is minstens 240 pixels hoog en schuift in beeld.** Met
  parameters, een body en een hint erboven bleven er op 1280×720 twee regels
  van over; het paneel schuift nu, niet het antwoord.
- **WebSockets zeggen dat ze hier niet werken**: de uitvoer noemt bij het
  starten elk websocket-endpoint. (XMLHttpRequest meldde dat eerst ook; die
  melding kwam in de praktijk nooit, want htmx viel al eerder om. XHR werkt nu,
  zie Een HTML-antwoord is een pagina.)

Niet opgelost, en bekend: een rij met veel endpoints schuift zonder dat je
dat ziet; in een pagina is er geen Terug na een 404 of 500; het veld Body
toont niet wat een formulier in de pagina stuurde; `print(end="")` in een
endpoint staat pas bij het volgende verzoek in de uitvoer (Pyodide bewaart
een regel zonder regeleinde); en een run die alleen de wheels wijzigt, draait
in een smalle CI-run de twee tests met de echte Pyodide niet.

**Wat een tweede review vond** (december 2026; drie lezers: de code van het
paneel, de app naast echte uvicorn en een echte browser gelegd, en een
doorloop als leerling). Elk punt heeft een test, tenzij erbij staat dat
alleen een browser het ziet:

- **De cookies van de app bewaart het paneel** (`cookies.ts`), zoals een
  browser: wat een antwoord met `Set-Cookie` zet, gaat bij elk volgend verzoek
  mee, uit het paneel, een klik, een formulier en een `fetch`. Zonder die pot
  stond er na het inloggen uit de cursus "niet ingelogd". `document.cookie`
  in de pagina leest en schrijft dezelfde pot (in een zandbak gooit het
  anders een SecurityError). Een ander project begint met een lege pot;
  Uitvoeren laat hem staan, zoals een browser na een herstart van de server.
- **De startup heeft dezelfde grens als een verzoek.** Een `while True` vóór
  de `yield` hield de run en elke volgende vast tot de pagina herladen werd.
- **Na het stoppen ruimt de runner op** (`OPRUIMEN`, een `gc.collect()` als
  de globals van de oude app los zijn). Een `SqliteDict` die bovenaan
  `main.py` open stond, hield anders zijn slot: het eerste verzoek na
  Uitvoeren wachtte vijf seconden op "database is locked".
- **Een verzoek is klaar als het antwoord compleet is** (`compleet` in
  `verzoek`). Een `BackgroundTask` loopt daarna door; zijn uitvoer en zijn
  fout ("Fout in een achtergrondtaak op regel …") komen in de uitvoer, want
  die blijft aangesloten zolang de app draait (`zetUitvoer`), ook tussen twee
  verzoeken.
- **`_direct` geeft eerst de lus de beurt.** Een `StreamingResponse` met een
  gewone generator viel anders niet onder de tijdgrens. En een endpoint dat
  zijn annulering inslikt, wacht de editor een halve seconde af (`_breek_af`)
  in plaats van voorgoed.
- **De app draait als taak via `_roep`**: `sys.exit()` in een taak gooit
  asyncio door naar de lus, en was dan een losse fout in de browser.
- **Het script in de pagina doet wat een browser doet** (alleen in Chromium te
  zien): een formulier kent alleen get en post (`method="delete"` is een GET,
  en dus 405), een `fetch` met een tekst-body krijgt `text/plain` (zonder las
  FastAPI de body als JSON: 200 hier, 422 thuis), een `AbortController`
  werkt, en een plaatje dat een script later in de pagina zet, haalt de
  editor alsnog op.
- **Een verzoek is voor de app van het moment waarop het verstuurd werd**
  (`voor` in `stuur`): Verstuur tijdens een run kwam bij de nieuwe app uit.
  Ctrl+Enter tijdens een run doet niets (`eenRunTegelijk` op de runner).
- **Het paneel houdt vast wat de leerling klaarzette** (methode, adres, body)
  zolang de nieuwe app dat endpoint kent, begint leeg bij een ander project
  (ook als dat weer FastAPI is: het paneel blijft dan gemount), en herhaalt
  na een mislukte run en de reparatie wat er in beeld stond.
- **Een run van het vorige project zet niets meer neer** (`sessieRef` in
  `useRunSession`): wie tijdens het laden van project wisselde, zag de
  endpoints van A naast de code van B.
- **Een bestand dat uit het project verdween, verdwijnt uit Pyodide**
  (`schrijfProject`, ook voor een gewoon Python-project). Wat het programma
  zelf schreef (een database), blijft staan.
- **De app-keuze is die van `fastapi dev`** (app, dan api, dan de eerste), een
  verzoek heeft `accept` en `user-agent`, `{pad:path}` kent het paneel van de
  app (`ruim`), en een schema dat omvalt heet niet "nog geen endpoints"
  (`zonderSchema`).

- **Na een klik of een formulier in de pagina is de balk een adresbalk**: het
  adres waar je bent, en een GET (het antwoord zegt erbij van welk verzoek
  het is). Met de POST van het formulier in de balk gaf "ga naar `/groet`"
  uit de les 422 of 405. Na Uitvoeren gaat het paneel terug naar de pagina
  met het formulier (`laatstePagina`), in plaats van een lege POST te tonen.
- **De adresbalk en "Je code is veranderd" staan vast; de rest schuift als
  één geheel** (`.rol`). Het antwoord heeft geen eigen schuifbalk meer: van
  een 422 stond `"msg"` anders onder de rand van zijn vak.
- **De uitvoer zegt één keer per database waar hij staat** (`databaseZin`):
  in het geheugen van de browser, weg na het herladen van de pagina. De
  lessen beloven dat de berichten er morgen nog zijn.
- **Een bestand dat de app niet gaf, laadt de browser niet ergens anders**
  (`data-adres` in `bouwPagina`): met het adres er nog in ging het via de
  `<base>` naar de echte `localhost:8000`, waar thuis de server van de
  leerling draait.
- **Een lege map uit de lijst bestaat ook voor de app** (`mappen` in
  `RunContext`): `StaticFiles(directory="static")` stopte anders.
- **De oude schrijfwijze van `TemplateResponse` krijgt een waarschuwing**
  (`_toon` in `server.ts`). De Starlette van de editor (0.47) neemt hem nog
  aan; de les belooft een TypeError.
- **Een los script als startbestand eindigt niet rood**: "Je programma is
  klaar. In main.py staat geen FastAPI-app …" is een gewone regel.
- **Voor elk project in de editor**: Enter neemt geen suggestie meer over
  (`acceptSuggestionOnEnter` in `MonacoPane`; na `from fastapi import
  FastAPI` en Enter stond er `import fastapi`), en het venster Nieuw bestand
  zegt dat de map ervoor moet.

In Chromium nagespeeld op een verse build (1280×720): inloggen met een
cookie en `document.cookie`, `fetch` zonder content-type (422), een formulier
met `method="delete"` (405), een plaatje uit `innerHTML`, een startup die
hangt (melding na 10 seconden, daarna start de volgende run), een lege map
`static`, de balk na een formulier, de melding in beeld na een wijziging,
terug naar het formulier na Uitvoeren, een tweede project dat leeg begint
zonder de bestanden van het eerste, en echt typen met Enter na een import.

Bekend en niet opgelost uit die review: `event.stopPropagation()` op een link
of formulier omzeilt de onderschepping (de pagina navigeert dan zelf weg);
wat een script anders dan een plaatje later toevoegt (een stylesheet, een
script, een `<video>`) wijst naar de echte `localhost:8000`; een module-script
met een eigen `import` laadt niet; `sqlite3.connect` bovenaan `main.py` werkt
hier in een `def`-endpoint en thuis niet (geen threads); Nieuw project en
dan Annuleren zet het paneel terug naar het begin; twee projecten delen één
werkmap in Pyodide, dus een `gastenboek.db` van het ene project is ook die
van het andere (weggooien kan onderaan het paneel); Uitvoeren draait altijd het startbestand, niet het bestand
dat open staat; `sqlitedict` in een gewoon Python-project werkt alleen als er
in dezelfde sessie een FastAPI-project draaide; op een telefoon is het paneel
klein tot je het op volledig scherm zet; en Tab komt niet uit de editor
(Ctrl+M van Monaco wel).

`fastapi-in-pyodide.test.ts` en `FastApiRunner.test.ts` draaien echte apps
met de echte Pyodide en de bestanden van de IDE: `def` en `async def`, pad en
query, 422 en 404, POST met JSON, HTML, fouten met regelnummer, geen app,
uvicorn, lifespan, templates en statische bestanden, het gastenboek met
`Form` en sqlitedict, een endpoint dat niet terugkeert, en opnieuw uitvoeren.
In Chromium nagespeeld op de gebouwde IDE: het startproject; een app met een
template, een stylesheet met een achtergrond, een script met `defer`, links,
formulieren, redirects en `fetch` in vier vormen; en het gastenboek. Na een
upgrade van Pyodide (zie Pyodide, Upgraden) zijn beide tests rood tot de
wheel-commit er is, net als `pyodide-kopie.test.ts`; loop daarna in de preview
ook een FastAPI-project na, want een nieuwe lock brengt een andere fastapi,
starlette en anyio mee, en de runner hangt aan `anyio.to_thread.run_sync`.
