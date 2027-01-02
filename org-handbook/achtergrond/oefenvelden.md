# Gedeelde onderdelen, oefenvelden en editors

Achtergrond bij de root-`CLAUDE.md`: waarom een regel er is, wat er gemeten is en wat
eerder misging. De regels zelf staan daar.

## Gedeelde onderdelen

Een onderdeel in `packages/shared/components` of `packages/shared/theme` staat
in elke cursus, en een fout erin dus ook. In januari 2027 had de helft geen
test, en de meeste fouten die toen boven kwamen, zaten in die helft.
Sindsdien:

- **Elk gedeeld onderdeel heeft een componenttest** (`*.test.tsx`).
  `components/componenten-getest.test.ts` loopt de imports van de tests af en
  noemt wat geen enkele test toont; een uitzondering staat daar met een reden.
- **Een test gebruikt de nagemaakte Docusaurus** in
  `packages/shared/nep-docusaurus`. `vitest.config.ts` wijst
  `useDocusaurusContext`, `@theme/Layout`, `@theme-init/…` en co. daarheen;
  `zetCursus('web', { … })` kiest de cursus waarin het onderdeel staat. `Link`
  en `useBaseUrl` vervangt een test zelf:
  `vi.mock('@docusaurus/Link', () => import('../../nep-docusaurus/Link'))`.
- **De pagina's met leerdoelen draaien met het echte bestand van elke cursus**
  (`Leerdoelen/paginas.test.tsx`): elke route, elk adres en elk anker, de
  volgorde van de koppen, en elk concept van het niveau.
- **Web en de Online Editor bouwen het voorbeeld van een website met dezelfde
  code** (`components/FoutMelding/document.ts`): de berichten van de pagina, en
  van welk bestand en welke regel elk stuk komt. Wat verschilt (welke bestanden,
  en waar ze komen), staat in hun eigen `buildDoc.ts`. Bij het samenvoegen zijn
  300 combinaties van lescode met de oude en de nieuwe versie gebouwd; de pagina's
  waren gelijk.
- **De privacypagina wacht op Matomo** (`matomoVolgStatus`). Matomo laadt pas
  na de pagina: bij een rechtstreeks bezoek zei `/privacy` altijd dat de
  statistieken niet actief waren, zonder knop om bezwaar te maken, terwijl het
  bezoek wel telde. In Chromium nagespeeld, met Matomo na 0,8 en 5 seconden en
  met een blokkade.
- **Een anker uit het adres lees je met `ankerVan`** (`anker.ts`):
  `decodeURIComponent` gooit op `#50%`, en dan is de pagina weg.
- **Of een link naar een andere cursus gaat, zegt `useAndereSite`**
  (`SiteLink/doelsite.ts`), voor elk onderdeel dezelfde.

**Elk oefenveld heeft een test die het opent en gebruikt** (januari 2027). De
velden van web, algoritmes, linux en de speeltuin van play hadden alleen tests
van hun rekenwerk; in elk van de vier zat een fout die een leerling kon
tegenkomen. `oefenveld/velden-getest.test.ts` noemt een veld dat geen enkele
componenttest laadt. Hoe zo'n test werkt:

- **Zo veel mogelijk is echt**: CodeMirror in web en play, xterm in linux (het
  scherm komt uit zijn buffer, alleen `open` is nagemaakt), de opslag (met een
  Map als database). Python en de pagina in het voorbeeld zijn nagemaakt: die
  hebben hun eigen tests en de rooktests in Chromium.
- **Wat de test vond, staat erin**: in web maakte de wachttijd na het typen de
  console leeg na Reset of herladen, zonder dat de pagina opnieuw draaide, en
  kwam een late regel van de vorige pagina na Run in de console; in linux
  wiste `clear; ls` ook de uitvoer van `ls`; in play deed Ctrl+Enter tijdens
  een spel niets, gaf een klik vlak na het laden een Engelse fout, en opende
  de editor met oude code als de leerling een voorbeeld koos terwijl hij nog
  laadde.
- **`@docusaurus/Link`, `BrowserOnly`, `router` en co. wijzen in
  `vitest.config.ts` naar één kopie.** pnpm geeft algoritmes een andere kopie
  van Docusaurus dan `packages/shared`, en een `vi.mock` in een test van
  algoritmes verving dan de Link van de gedeelde onderdelen niet.

## Een melding boven het veld bij een fout

Geeft het programma van een leerling een fout, dan staat er midden boven het
oefenveld een melding: de regel, de fout zoals Python hem geeft, en links
naar de uitleg van de cursus ("Fout op regel 3: NameError: name 'leeftijd' is
not defined", "Wat betekent NameError?"). Zonder fout staat er niets. De
opdrachtgever vroeg erom voor de speeltuin van play (december 2026: waarom
niet midden boven een melding, alleen als er een fout is, met links naar hoe
je de fout begrijpt en oplost) en daarna voor de python-cursus. Het onderdeel
is `packages/shared/components/FoutMelding`; een veld geeft het de fout
(`{ tekst, soort, regel }`) en de uitleg van zijn cursus (`FoutUitleg`: per
soort een adres, en twee algemene links). Wat vastligt:

- **De links openen in een nieuw tabblad**: de les, de code en de uitvoer
  blijven staan.
- **De links staan niet in de HTML van de build** (de melding is er pas bij
  een fout), dus de linkcontrole van Docusaurus en `cross-links` zien ze
  niet. Elke cursus legt zijn lijst in een test naast de pagina waar hij naar
  wijst, in beide richtingen: `foutuitleg.test.ts` van python (de koppen van
  `src/pages/hulp.mdx`, elk met een vast id) en `FoutMelding.test.tsx` van
  play (de uitklapblokken van `src/pages/er_gaat_iets_mis.md`). Een nieuwe
  soort fout op zo'n pagina hoort ook in de lijst.
- **Een soort zonder eigen uitleg** (in python een AttributeError) linkt naar
  de fouten die vaak voorkomen.
- **De melding maakt het veld niet hoger dan op het scherm past.** In het
  python-veld gaat zijn hoogte van de editor en de uitvoer af (`binnen` in
  `CodeExercise`); in play van het vak van het spel, dat dan al gestopt is.
- **Hij schuift in beeld** (`scrollIntoView`, alleen als hij er niet al
  staat) met een `scroll-margin-top` die de navbar en de rij tabbladen
  vrijlaat, en de fout zelf is hooguit twee regels.
- **Andere code in het veld haalt hem weg**: een nieuwe run, Reset, een
  bewaard programma dat opent. "Fout op regel 7" stond anders boven code
  zonder die regel.
- **In het python-veld staat de fout ook nog in de uitvoer** ("Fout op regel
  3" en de fout), op de plek waar hij viel tussen wat het programma printte.
  `foutVan` in `PyodideProvider.ts` geeft de melding dezelfde regel en
  dezelfde fout (`onFout` van `runPython`).
- **Hij blijft staan terwijl de leerling typt.** Die heeft de melding en de
  links nodig terwijl hij de fout herstelt; het nummer is dat van de run,
  net als in de uitvoer eronder.
- **Eén woord voor de regel**: "Fout op regel 3", boven het veld, in de
  uitvoer en in Stap voor stap. Eerst stond er boven het veld "in regel".
- **Stap voor stap schrijft van een waarde alleen uit wat in de tabel past**
  (`_stapper_tekst` in `trace/recorder.ts`): 200 tekens, bij elke stap en voor
  elke variabele. Met een gewone `repr()` kostte een lijst van een miljoen
  getallen in de les Logaritmisch van algoritmes 39 seconden voor de eerste
  stap in beeld was; nu nog geen twee. De tekst is gelijk aan het begin van
  `repr()`, en `recorder.test.ts` legt ze naast elkaar.
- **De fout is de eerste regel zonder inspringing na de laatste
  `Traceback`** (`foutVan`). Van onderaf zoeken naar een naam op Error of
  Exception noemde bij een eigen fout (`class TeJong(Exception)`) de fout die
  de leerling net had afgevangen, met een link naar de uitleg daarvan.
- **Een programma dat zichzelf stopt** (`sys.exit()`) krijgt geen melding.
- **Op een krap scherm geven de code en de uitvoer verder mee**
  (`MIN_ONDER_MELDING`): met de gewone ondergrens van het veld kwam de
  melding er bovenop.
- **Een cursus zet hem aan** door het veld te zeggen waar zijn uitleg staat
  (`foutUitleg` van `CodeExercise` en `PythonPlayground`; python doet dat in
  `src/components/CodeExercise` en `src/pages/playground.tsx`). Zonder is er
  geen melding: ctf heeft geen pagina om naar te linken.
- **Algoritmes linkt naar de pagina van de python-cursus.** De cursus heeft
  geen eigen pagina en leert dezelfde taal. De lijst met soorten staat
  daarom in `@coderius/python-runner/foutuitleg` (`foutUitlegPython(adres)`):
  python geeft `/hulp` mee, algoritmes het adres uit de registry
  (`routeUrl('python', '/hulp')` in `src/data/foutuitleg.ts`). Het veld van
  algoritmes (`PyRunner`) haalt de hoogte van de melding van de editor en de
  uitvoer af in `veldOpmaak` (`melding`); de editor mag er lager door worden,
  tot drie regels.
- **In algoritmes draait de klaargezette code onder een eigen naam**
  (`KLAARGEZET` in `PyRunner/draai.ts`). De regel van de fout is de laatste
  stap in `<exec>`, de code van de editor. Met dezelfde naam voor beide wees
  "Fout op regel 2" bij een test in de klaargezette code die faalde naar
  regel 2 van code die de leerling niet ziet; nu is het de regel in de editor
  die de test aanriep (`pyrunner-namespace.test.ts`, met de echte Pyodide).
- **Alleen een fout van Python geeft de melding** (`foutVoorMelding` in
  `PyodideProvider.ts`, voor python en algoritmes). Kan Pyodide niet laden
  (een schoolnetwerk dat het bestand tegenhoudt), dan stond er "Er ging iets
  mis: Kan … niet laden" met links naar de uitleg van foutmeldingen, bij code
  die nooit gedraaid had. De fout staat dan alleen in de uitvoer. In
  algoritmes geldt dat ook voor het klaarzetten (`gestart` in `PyRunnerImpl`):
  houdt het netwerk de wheels van matplotlib tegen, dan is de
  ModuleNotFoundError niet van de leerling. En een `pyodide.js` die niet
  laadde, gaat uit de pagina: de klik op Voer uit vond hem anders terug en
  bleef op "Python wordt geladen" staan (`usePyodide.test.ts`).
- **De code van de runner van algoritmes draait ook onder een eigen naam**
  (`VAN_DE_RUNNER`, `<coderius>`): matplotlib klaarzetten, de grafieken en de
  bomen ophalen. Een grafiek die pas bij het tekenen omviel, gaf "Fout op
  regel 17" bij een programma van zes regels. En wat het programma printte
  voordat het omviel, blijft in algoritmes boven de fout staan: eerst was dat
  weg.

- **Web heeft de melding in zijn velden met een Run-knop** (de lessen over
  JavaScript), met het bestand erbij: "Fout op regel 3 van script.js". Het
  veld heeft meer bestanden, dus `Fout` heeft een `bestand`; is alleen het
  bestand bekend (een accolade vergeten), dan staat er "Fout in script.js".
  De regel is die in het bestand van de leerling, niet die in het document
  van het voorbeeld, en de eerste fout sinds Run blijft staan. In een veld
  dat meeloopt met het typen staat de fout alleen in de console: halve code
  is daar telkens een fout. De uitleg staat op `/hulp` van web. Zie
  `sites/informatica/web/CLAUDE.md`.
- **De Online Editor heeft hem in elk project** (december 2026, op verzoek
  van de opdrachtgever), boven de code (`ProjectEditorImpl`). Een runner geeft
  zijn fout met `ctx.meldFout` en zegt met `foutUitleg` waar de uitleg staat
  (`runners/uitleg.ts`, adressen uit de registry): Python, FastAPI en
  MicroPython linken naar Hulp van python, een spel met play naar de pagina
  van play, een website naar Hulp van web. De lijsten van web en play staan
  daarom in `@coderius/shared/components/FoutMelding/uitleg`, en het lezen
  van een fout in een website in `…/FoutMelding/web` (`foutVan`): het
  oefenveld van web en de editor delen ze. De melding noemt altijd het
  bestand ("Fout op regel 7 van tictactoe.py"), want een project heeft er
  meer. Python en FastAPI nemen de fout uit de traceback van Pyodide
  (`foutVanRun` in `runners/fout.ts`); FastAPI ook bij een fout in een
  endpoint, uit het paneel of uit een script. Play en MicroPython krijgen hun
  uitvoer in stukken, en `TracebackLezer` geeft de fout zodra de regel van de
  fout af is (op het board heet het startbestand `main.py`, `bordNamen`; een
  fout uit de REPL geeft geen melding, `vanProject`). Een
  website-project draait live mee met het typen: daar verandert de melding
  alleen na twee seconden zonder typen (`foutNaPauze.ts`, de keuze van de
  opdrachtgever): dan komt hij, wisselt hij, of gaat hij weg als de run geen
  fout gaf. Tijdens het typen blijft staan wat er stond; eerst ging hij bij de
  eerste toets weg en kwam hij na de pauze terug, en sprong de code op en
  neer. Daarvoor
  onthoudt `bouwDoc` van de editor per regel van het document uit welk
  bestand hij komt, net als in de web-cursus. Een script staat in een blok
  (`{ … }`) en niet meer in een `try`: met `try` ving de editor elke fout
  zelf, zonder regel. Het blok houdt `let` en `const` per bestand, zoals de
  `try` deed (twee scripts met elk een `const knop`), en zijn sluitende
  accolade hoort bij het bestand: een vergeten accolade geeft "Fout in
  script.js". Elk document heeft een eigen token: een fout uit een timer van
  de vorige pagina telt niet voor de nieuwe. Een run die hetzelfde document
  bouwt (de leerling typte in een ander bestand), houdt zijn token, zodat het
  voorbeeld niet opnieuw laadt en wat erin ingevuld stond blijft. Na de tag
  van een script begint een nieuwe regel, zodat een inline script erachter
  bij de HTML hoort, net als na de `</style>` van een stylesheet en na het
  script van de editor bovenaan. Een ander project begint zonder de pagina
  van het vorige (`reset`). Een fout zonder regel noemt geen bestand (`plekVan`), en
  achter de fout van de logger van play valt " (game_loop_wrapper.py:31)"
  weg. Een nieuwe run en een ander
  project beginnen zonder melding (`useRunSession`), en een run die al
  vervangen is, zet er geen meer. Een script naast een FastAPI-app laat de
  melding van de app staan; die van een vorig script haalt het weg.
  `fout.test.ts`, `foutNaPauze.test.ts`, `buildDoc.test.ts`,
  `useRunSession.test.tsx` en `FastApiRunner.test.ts` pinnen het vast; in
  Chromium nagespeeld op de gebouwde IDE en play (een NameError in Python,
  delen door nul in een endpoint, een TypeError in `script.js` na de pauze,
  een NameError in een spel). De console van een spel in de editor kort de
  traceback nog niet in, zoals de speeltuin van play doet.

In Chromium nagespeeld op de gebouwde python-site (een NameError, een
vergeten haakje, delen door nul, een ValueError (toen nog zonder eigen
uitleg) en een programma van 25
regels, op 1280×720, 1366×768 en 390×800): de melding staat boven de code,
het paneel blijft binnen het scherm, en elk adres komt op de pagina Hulp bij
zijn kop uit. `meet-les-tabs python --streng --klik`: 787 van de 787
schermen passen, en na een klik op Uitvoeren 518 van de 518. Na een klik op
Tip en Oplossing waren vier metingen 9 pixels te lang (16f.2, 15j.2 en
15k.1): met de oplossing open stond het label "Probeer het zelf" in de balk
boven de code op twee regels. De balk blijft nu één regel (zie Wat elke
editor doet). Voor
algoritmes nagespeeld in les bubble sort, Aanpassen (een NameError, een
IndexError, een vergeten haakje, `sys.exit()` en een programma van 31 regels,
op 1280×720, 1366×768 en 390×800): de melding staat boven de code en het
paneel blijft binnen het scherm. Voor play: zie `sites/informatica/play/CLAUDE.md`.

## Wat elke editor doet

De opdrachtgever vroeg om meer in de editors dat helpt bij het coden, zonder
AI (december 2026). Er zijn vijf editors: de Python-editor van python en
algoritmes (`HighlightedEditor` in `packages/python-runner`, een textarea
boven een gekleurde laag), CodeMirror in web (`EditorPane`, via
`@uiw/react-codemirror`), in play (`CodeRunner/CodeEditor.js`, zelf gebouwd)
en in robotica (`WebMicroEditor`), en Monaco in de Online Editor
(`MonacoPane`). Wat ze nu allemaal doen, elk met een test:

- **De regel van een fout licht op in de code**, naast de melding boven het
  veld. In de Python-editor, web en play alleen zolang de code die van de
  fout is (`foutBij`, `codeBijFout`, `foutRegelNu`): na een wijziging klopt
  het nummer niet meer. Monaco verschuift een markering zelf met de code
  mee; daar is het een rode regel en een golflijn (`setModelMarkers`,
  `foutInBestand`), alleen in het bestand van de fout. In web licht hij
  alleen op in het tabblad van zijn bestand (`regelInTab`). Robotica had dit
  al (`foutRegelExtension`).
- **De Python-editor doet wat een code-editor doet** (`bewerken.ts`): een
  haakje of aanhalingsteken sluit vanzelf (alleen voor een spatie, een
  sluithaakje, `:` of `,`; een aanhalingsteken niet na een letter), een
  sluitteken dat er al staat wordt overgeslagen, Backspace in een leeg paar
  haalt beide weg, Ctrl+/ zet regels aan of uit als commentaar, Alt+↑ en
  Alt+↓ verplaatsen een regel, Shift+Alt+↑ en ↓ kopiëren hem, het haakje
  bij de cursor en zijn paar hebben een rand (`paarBij`, buiten strings en
  commentaar), en de regel met de cursor is licht gekleurd. Elke bewerking
  gaat via `voerUit` (`execCommand`), zodat Ctrl+Z hem terugdraait.
- **Esc en dan Tab gaat uit de editor**, ook in de Python-editor: daar
  sprong Tab altijd in, en wie met het toetsenbord werkte, zat erin vast.
  CodeMirror doet het zelf (binnen twee seconden na Esc); Monaco heeft
  Ctrl+M.
- **Play heeft zoeken, aanvullen en Ctrl+Enter** (`searchKeymap`,
  `completionKeymap`, `closeBracketsKeymap`, met `@codemirror/search` als
  eigen afhankelijkheid). Web had ze via de basicSetup van @uiw.
- **Web houdt Ongedaan maken over een wissel van tabblad heen**: elk tabblad
  (HTML, CSS, JS) heeft een eigen editor die blijft staan (`hidden`), in
  plaats van één editor met een `key` die bij elke wissel opnieuw begon.
  Ctrl+Enter is Run in een veld met een knop Run.
- **Een knop Aa in elke editor** (`packages/shared/components/EditorHulp`)
  opent een venster met A− en A+ en de sneltoetsen van die editor. Eén knop,
  zodat de balk van een smal veld (de codekolom van algoritmes) op één regel
  blijft. De lettergrootte geldt voor elke editor in elke cursus tegelijk en
  staat onder één sleutel (`coderius:editor-lettergrootte`, bewust zonder
  `storageKey`, zoals de kleurmodus). De editors lezen hem met
  `useLettergrootte`: de Python-editor zet `--editor-schaal` en de opmaak
  rekent ermee (regelnummers, gekleurde laag en textarea samen, anders staat
  de cursor naast de tekst; in een tabblad van algoritmes keer
  `--code-schaal`), CodeMirror krijgt een thema (in play in een eigen
  `Compartment`, zodat de geschiedenis blijft), Monaco een `fontSize`.
  Robotica houdt zijn eigen A− en A+ en krijgt alleen de lijst
  (`letters={false}`). De balk boven de code blijft één regel, ook met de
  tip of oplossing open, als de codekolom tot 280 pixels smal wordt: het
  label kort in tot niets, de knoppen krimpen niet (krimpend brak de laatste
  al af bij een halve pixel te weinig), Aa staat er zolang niet, en onder 420
  pixels (een container query, ook de balk op een telefoon: daar paste
  "Laden..." wel en "▶ Uitvoeren" niet, en was het veld na het laden van
  Python 33 pixels hoger) valt het label weg en hebben de knoppen minder
  ruimte om hun tekst. Een balk op twee regels maakte het scherm 17
  tot 58 pixels te lang (`balk.test.ts` van python-runner,
  `verborgen-opmaak.test.ts` van algoritmes); alleen `--klik` meet dat.
  De lijst van CodeMirror wordt in de test van play
  naast de keymaps van CodeMirror gelegd, voor Windows en voor een Mac:
  opnieuw doen is daar Ctrl+Y, niet Ctrl+Shift+Z.

## Oefenvelden bewaren hun code

Het oefenveld van web (`CodeEditor`), dat van python (`CodeExercise`) en
de speeltuin van play (`PygbagRunner`, sinds elke opdracht daar een eigen
veld heeft, en de losse pagina `/speeltuin`) bewaren de code van de leerling
in de IndexedDB van zijn browser. De opslag
en de hook staan in `packages/shared/oefenveld` (`maakOpslag`, `useOpslag`);
een veld zegt welke site het is en uit welke delen zijn code bestaat (web:
html, css en js; python en play: code). Elke site heeft een eigen database
(`coderius:<site>:oefenvelden`, store `velden`), en een veld vindt zijn werk
met het pad van de les, de vingerafdruk van zijn startcode (het zaad) en het
hoeveelste veld met die startcode het is. Een andere startcode is dus een
nieuw veld, en een veld dat je ertussen zet, schuift het werk één veld op.
Naam, zaad, sleutel en de vorm van een regel liggen vast in
`oefenveld/opslag.test.ts`: verander je er een, dan is het werk van elke
leerling onvindbaar.

Issue 216 ("codeblokken worden niet meer onthouden") bracht dit bij elkaar.
Wat er mis was:

- **Het veld van python bewaarde niets**, en zei dat zelf. Het python-veld
  krijgt zijn opslag van de site (`site="python"` in
  `src/components/CodeExercise`); zonder `site` bewaart een veld niets.
- **Wie typte en binnen een halve seconde herlaadde, was dat werk kwijt.**
  Het veld schrijft een halve seconde na de laatste toets, en bij `pagehide`
  meteen; maar een schrijfactie naar IndexedDB die dan begint, breekt de
  browser af. In Chromium gemeten: tot 450 ms na de laatste toets was het
  werk weg, vanaf 600 ms niet. Bij vertrek gaat de code daarom ook als
  noodkopie naar localStorage (dat schrijft meteen); het veld leest hem bij
  het volgende laden, zet hem in de database en gooit hem weg.
- **Op een trage computer gaf het veld het lezen op.** Na anderhalve seconde
  zonder antwoord opent een veld met zijn startcode en bewaart het die sessie
  niets (schrijven over werk dat niet te lezen was, gooit het weg). Die
  anderhalve seconde telt nu in tikken van 100 ms: zolang de processor met de
  pagina bezig is, komt er geen tik, en ook geen antwoord. Met een twintig
  keer vertraagde processor kwam het werk eerst in drie van de vier velden
  niet terug.

**Een veld met opslag draagt `data-zaad`**, en het meetscript wacht bij zo'n
veld op zijn editor (`EDITOR_VAN_VELD` in `meet-selectie.js`: de CodeMirror
van web of de textarea van python), hoogstens tien seconden per tabblad.
Toen het python-veld `data-zaad` kreeg en het script alleen CodeMirror kende,
wachtte het bij elk python-scherm die tien seconden uit: de drie meetjobs
van python duurden een kwartier, vier keer zo lang als nodig. Geef je een
ander veld opslag, zet zijn editor dan in `EDITOR_VAN_VELD`.

`oefenveld/useOpslag.test.tsx` speelt beide na en faalt zonder de reparatie.
Of een schrijfactie bij herladen aankomt, ziet alleen een browser: speel het
na een wijziging na (typen, meteen herladen, kijken of het er staat).

**Een veld van python met alleen commentaar is leeg.** "# Schrijf hier je
code" moest een leerling eerst weghalen (116 velden). `startcode.ts` in
`packages/python-runner` maakt van startcode met alleen commentaar een leeg
veld met die tekst als aanwijzing (grijs, weg zodra er iets staat); de les
verandert er niet voor. Commentaar tussen code blijft staan. Reset vraagt in
een veld met opslag eerst of het zeker is: wat bewaard was, komt niet terug.

**Mijn programma's** (issue 269). De twee losse speeltuinen, de
Python-Playground (`/python/playground`) en de speeltuin van play
(`/play/speeltuin`), bewaren de code in de editor vanzelf, met dezelfde opslag
als de oefenvelden (de Playground sinds deze issue, met `site="python"`; zonder
`site` bewaart hij niets). Daarnaast heeft elk een knop Mijn programma's
(`packages/shared/components/MijnProgrammas`, opslag in
`packages/shared/programmas`): bewaar wat er staat onder een naam, open of
verwijder een bewaard programma, download de code als `.py`, of open een
`.py`-bestand van de computer. Dezelfde naam (hoofdletters tellen niet)
vervangt het oude programma, na een vraag. Openen vraagt het eerst als wat er
staat nergens bewaard is. Een eigen database per speeltuin
(`coderius:<site>:playground-programmas`, `…:speeltuin-programmas`), met de
hele lijst onder één sleutel; `programmas.test.ts` en
`MijnProgrammas.test.tsx` pinnen de vorm en het gedrag vast. Een gekozen
bestand wordt gelezen met `tekstVan` (FileReader als `File.text()` er niet
is), hooguit 200 kB.
