# De Online Editor: play, zip en CS50

Achtergrond bij de root-`CLAUDE.md`: waarom een regel er is, wat er gemeten is en wat
eerder misging. De regels zelf staan daar.

## Python met play in de Online Editor

Issue 268. De IDE heeft een projecttype Python met play (runner `play`,
sjabloon `play-spel`): `main.py` met eventueel andere `.py`-bestanden, mappen
en plaatjes, die elkaar importeren en laden zoals op de eigen computer. Het
draait niet in de Pyodide van de editor, maar op de spelerpagina van play
(`/play/speler`, `sites/informatica/play/src/pages/speler.tsx` en
`src/components/Speler/`). Daar staan de wheels van play en pymunk, en de
zandbak van de speeltuinen: dezelfde srcdoc (`buildSharedRunnerSrcDoc`),
zonder `allow-same-origin`, zodat de code van de leerling niet bij de opslag
van de cursussen kan. De editor zet de pagina in een iframe naast de code
(`packages/editor/src/runners/play/`) en praat ermee met postMessage: eerst
`hallo` tot de pagina antwoordt, dan `run` met alle bestanden (een plaatje als
`data:`-URL) en het startbestand, en `stop`. Beide kanten kijken naar de
herkomst: de editor alleen naar de origin van de speler, de speler alleen naar
een ouder op dezelfde host (`isVertrouwd`, bij `pnpm start` ook twee poorten van
localhost), of naar de IDE op zijn oude subdomein (ide.coderius.nl, tot
`legacyLiveUntil`): die opent de speler met het volle adres op de vak-host
(`spelerAdres.ts` in `sites/informatica/ide/src/client`). Met het pad op de eigen
host kwam de speler daar uit op informatica.coderius.nl, en stuurde de editor zijn
berichten naar de verkeerde origin ("Failed to execute 'postMessage'"). Na
`legacyLiveUntil` (een datum in Nederland) vertrouwt de speler dat subdomein
niet meer (`oudeEditorLeeft`); staat de klok van een computer maanden vooruit,
dan start een spel daar dus niet, en dat risico is genomen. Het adres zet de IDE uit de registry (`runtime-paths.ts`),
zonder slash erachter: play bouwt met `trailingSlash: false`.

De zandbak zet de bestanden bij elke run in een lege `/home/pyodide/project`
(`zetProjectKlaar` in `engine.js`): eerst de werkmap uit (een map die de
werkmap is, gaat niet weg), modules uit die map uit `sys.modules`, dan
schrijven, `chdir` en `sys.path`. De regels staan in `Speler/protocol.js`
(`maakRun`): geen pad buiten het project, hooguit 200 bestanden en 30 MB, een
programma met play krijgt `play.start_program()` als het die vergeet en een
programma met alleen pygame een `await` in de lussen van het startbestand
(`ensureAsync`); een foutmelding noemt `main.py` en de andere bestanden bij hun
naam, zonder de regels uit de binnenkant van Pyodide (`netteMelding`). Een
pygame-lus keert niet terug en de reset van play stopt hem niet: Stop, of
opnieuw starten terwijl hij loopt, maakt een nieuwe zandbak (een paar
seconden). Een spel loopt tot Stop; de knop Uitvoeren is zolang Bezig, en
Ctrl+Enter start het opnieuw. `protocol.test.ts` en `verbinding.test.ts`
pinnen de regels vast. Wat alleen een browser ziet (twee bestanden en een map,
een plaatje uit een map, de melding uit een ander bestand, een pygame-lus
stoppen en daarna weer starten, de pijltjes in het spel vanuit de IDE) is
nagespeeld in Chromium, met play en de IDE onder één origin. Komt er op `/play/speler` een andere pagina van play binnen (een server of
service worker die bij een onbekend adres de startpagina geeft), dan start de
speler daar ook. Eerst lag dan de navbar van play over het spel, en leek de
IDE een website te tonen. Het vak van de speler bedekt nu de hele pagina, boven
alles (`VAK_STIJL` in `Speler/protocol.js`). De IDE toont het iframe pas als de
speler hallo zei; tot dan staat er "Speler laden…", en na twintig seconden dat
de speler niet laadt (`spelerStatus` in `runners/play/verbinding.ts`). Het
paneel heet Spel, niet Voorbeeld (`previewLabel` van de runner). Nagespeeld in
Chromium: een gewone run, de startpagina van play op het adres van de speler, en
een kale webpagina daar. Lokaal met
`pnpm start` draaien de sites op eigen poorten: zet dan het adres van de
speler met `setPlaySpelerUrl`, of bouw beide en serveer ze samen.

## Een project als zip in de Online Editor

Een project staat in de browser van één computer. Downloaden (.zip) haalde het
eruit; sinds januari 2027 opent Nieuw project, Een .zip openen het weer
(`ProjectEditor/zip.ts` en `uitZip.ts`, `uitZip.test.ts`). Ook wie één zip
uploadt in een project, krijgt de vraag of hij hem als project wil openen. Wat
vastligt, elk met een test:

- **Wat voor project het is, staat in het commentaar van de zip** (`ZIP_MERK`):
  de naam, de runner, het startbestand, en welke bestanden de leerling als tekst
  typte terwijl hun naam dat niet zegt (`logo.svg`, `.env`). Zo komt het project
  precies zo terug, en ziet een docent of een nakijker geen extra bestand.
- **Zonder dat commentaar kijkt de editor naar de bestanden** (`raadProject`):
  een map die een leerling zelf inpakte, of uitpakte en weer inpakte. De
  imports zeggen de soort; het startbestand is `main.py`, of anders een bestand
  dat geen ander bestand importeert. De map om alles heen valt weg, net als wat
  een computer erbij zet (`__MACOSX`, een venv).
- **Openen maakt altijd een nieuw project**; bestaat de naam al, dan met (2).
  Het schrijft nooit over een project heen.
- **De grenzen gelden vóór het uitpakken** (1000 bestanden, 100 MB, 5 MB per
  bestand): een kleine zip kan gigabytes worden. Een te groot bestand slaat de
  editor over, en hij noemt het.

## CS50-projecten in de Online Editor

Op niveau 1 van Algoritmes maakt iedereen Shopping en Tic-Tac-Toe van CS50 AI,
en PageRank is een van de keuzeprojecten. De opdrachtgever wilde ze zonder
installatie kunnen maken (december 2026). De IDE heeft daarom drie
startprojecten met de bestanden van CS50 (`sites/informatica/ide/src/cs50/`):
Tic-Tac-Toe in de speler van play (`runner.py` met pygame, zoals bij CS50), en
PageRank en Shopping in Python. Wat vastligt, elk met een test
(`cs50.test.ts`, `bron.test.ts`, `pakketten.test.ts`, `cs50-in-pyodide.test.ts`):

- **De bestanden staan in `static/cs50/` van de IDE, niet in de bundel**:
  `shopping.csv` is een megabyte. Een startproject met een `bron`
  (`TemplateBron` in `vfs/types.ts`) haalt ze op als de leerling hem kiest
  (`haalBron`). Wat geen tekst is (het lettertype), wordt een data:-URL. Komt
  één bestand niet aan, dan is er geen project, maar een melding.
- **Ze zijn letterlijk CS50, op één aanpassing na.** `pnpm haal:cs50` haalt
  de drie zips bij cdn.cs50.net, legt ze tegen een vaste sha256 en schrijft
  per bestand de sha256 naar `src/cs50/bestanden.json`. De editor geeft geen
  argument op de opdrachtregel mee, dus `pagerank.py` en `shopping.py` krijgen
  bovenaan `main()` vier regels die `corpus0` of `shopping.csv` invullen, en
  bovenaan een regel met de bron (`aanpassing.mjs`). De test haalt die
  aanpassing er weer af en legt het resultaat tegen het origineel.
- **De licentie is CC BY-NC-SA 4.0, niet die van de site**: `static/cs50/LEESMIJ.md`
  noemt de bron, de dataset van UCI achter `shopping.csv` (CC BY 4.0) en het
  lettertype (Apache 2.0). De oplossing van een project staat nergens: de
  uitwerking in `cs50-in-pyodide.test.ts` staat alleen in de test.
- **De Python-runner laadt scikit-learn als het project het importeert**
  (`pakketten.ts`: `sklearn`, `numpy` en `scipy`). Daarvoor stond er niets,
  en gaf `import numpy` in de IDE `ModuleNotFoundError`. De eerste keer zegt
  de uitvoer dat het laden even duurt. Komt een wheel niet aan, dan zegt hij
  dat het netwerk het tegenhield, en draait de code niet. De wheels staan in
  `static/pyodide/` (`scikit-learn` in `haal:wheels`).
  threadpoolctl (onder scikit-learn) gaf bij de eerste training een Engelse
  `RuntimeWarning` over `JsProxy.as_object_map()` in de uitvoer; die ene
  waarschuwing staat uit (`ZONDER_WAARSCHUWING`).
- **Een fout in Tic-Tac-Toe noemt de regel in `runner.py`.** De speler zet een
  programma met alleen pygame in `async def main()` (`ensureAsync`), en de
  melding noemde die aanroep: "runner.py, line 149" bij een bestand van 146
  regels, en "in main" voor het hoofdniveau. `netteMelding` laat de aanroep
  weg als de run omhuld is (`Speler/protocol.test.ts`).
- **De lessen van Algoritmes wijzen erheen**: Aan de slag met Shopping en met
  PageRank, Draai het zelf bij minimax (optie B), de routepagina en de
  inleiding van de leerdoelen noemen de Online Editor en de kaart zoals hij
  daar heet. Hernoem je een kaart in `templates.ts`, dan valt
  `online-editor.test.ts` van algoritmes om.

Een review vond daarna, elk nu met een test:

- **Optie B van "Draai het zelf" zei "De imports staan er al"**, terwijl
  `tictactoe.py` van CS50 alleen `math` importeert. De `result` uit bouwsteen
  10 gebruikt `copy`, en de eerste klik gaf `NameError`; in Chromium
  nagespeeld, met en zonder `import copy`. `online-editor.test.ts` legt elke
  import van de minimax-lessen naast het bestand van CS50 en optie B.
- **De beginpagina's zeggen dat het project in de browser staat** en dat je
  het met Downloaden (.zip) bewaart en inlevert, en op een andere computer
  weer opent (zie Een project als zip).
- **De kiezer zegt dat hij ophaalt** ("Bestanden van … ophalen…") en zet de
  kaarten uit (`bestandenVan` in `vfs/bron.ts`); een tweede klik gaf eerst een
  tweede project. Annuleren tijdens het ophalen maakt geen project, en een
  afgebroken ophalen raakt de kiezer niet meer aan als er al een nieuwe keuze
  loopt (`ophaalVersieRef`; in Chromium nagespeeld met een vertraagde server).
- De docentenhandleidingen van algoritmes en de IDE noemen de projecten.
- **`cs50-in-pyodide.test.ts` staat in de IDE, niet in de editor.** Hij laadt
  scikit-learn en kost zo tien seconden. In de editor las hij de IDE met
  `siteDir`, en een test die een andere site leest, draait CI bij elke
  wijziging die geen code is (`LEEST_ANDERE_SITES`), ook een les van een
  andere cursus. Nu leest hij alleen zijn eigen site, en haalt hij de runner
  uit de exports van `@coderius/editor`; `cs50.test.ts` legt de keuze van het
  plan vast.
