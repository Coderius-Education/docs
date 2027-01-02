# Leerdoelen, nakijkers en begrippen

Achtergrond bij de root-`CLAUDE.md`: waarom een regel er is, wat er gemeten is en wat
eerder misging. De regels zelf staan daar.

## Leerdoelen

Een cursus met leerdoelen heeft één bestand, `src/leerdoelen.json`: de tabel
van de docent uit het beoordelingsblad, per concept één rij met per niveau
basis, gevorderd of expert naast elkaar. De niveaus zijn voor elke cursus
dezelfde vier (`packages/shared/leerdoelen/niveaus.json`), Niveau 1 tot en met
Niveau 4; een cursus zet in `niveaus` welke hij heeft (`["1", "2"]`), en de
nakijker maakt er de leerroutes van. Een concept dat niet bij een niveau hoort,
krijgt daar `null`: dan staat het niet op de pagina van dat niveau en telt de
nakijker het in die leerroute niet mee (`inTrack` in `packages/checker`). Noem op de sites alleen de niveaus, geen
schoolsoort; `leerdoelen.test.ts` weert die woorden uit de leerdoelen en de
pagina's. Een rij blijft op één regel, zodat je
de niveaus met het oog vergelijkt en een wijziging één regel in de diff is: `biome.json`
formatteert het bestand niet (een rij met een toelichting en drie niveaus
werd langer dan de 320 tekens die biome hoogstens toestaat), en
`leerdoelen.test.ts` eist het.
Elk concept wijst met `les` naar de les waar je het leert (een doc-id, met de
docs-plugin ervoor als twee plugins hetzelfde id hebben: `lego_auto:intro`); de
plugin zoekt titel en adres op en stopt de build bij een les die niet bestaat of
die in twee plugins staat. Een kop met een id op de leerdoelenpagina is een
`@theme/Heading`, anders kent Docusaurus het anker niet (`leerdoelen.test.ts`).
`createConfig` ziet het bestand en zet `packages/shared/plugins/leerdoelen.js`
aan: het overzicht `/leerdoelen` (links naar de niveaus en, bij meer dan één,
naar de vergelijking, en onderaan de uitleg van Bloom, voor elke cursus
gelijk), een pagina `/leerdoelen/niveau-<n>` per niveau, bij meer niveaus
`/leerdoelen/vergelijken` met bovenaan per overgang wat er verandert (`verschillen`: erbij, nu basis, nu gevorderd, nu expert, valt af; geen "makkelijker", want wat op een hoger niveau basis wordt, verwacht je van iedereen) en daaronder de niveaus naast elkaar, standaard alleen de rijen die verschillen, met in een veranderde cel wat hij was (`overgang`); de pagina van een niveau zet "was …" of "nieuw" bij een concept dat anders is dan het niveau ervoor, en het overzicht telt per niveau de verschillen (`Vergelijking.test.tsx`), een link in de footer, en na de build `leerdoelen.json` in de
root van de cursus voor coderius.nl. Een fout in het bestand stopt de build.
De denkvaardigheden, de cijfertabel, het sjabloon en de vuistregels staan in
`packages/shared/leerdoelen/bloom.json`. Elke denkvaardigheid heeft een
`omschrijving` (wat je doet, en bij analyseren, evalueren en creëren wat je
oplevert: een uitleg, een keuze met een reden, iets nieuws), en elk werkwoord
hoort bij één denkvaardigheid; evalueren heeft alleen beoordelen
(`leerdoelen.test.ts`); `leerdoelen/index.js` leest en
rekent (`leesLeerdoelen`, `cijferVoor`, `sjabloonZin`, `moeilijkheidVoorstel`),
zodat pagina en nakijker hetzelfde zeggen. De nakijker van een cursus maakt
zijn concepten met `leerdoelenNaarConfig` (`packages/checker`); een rij zonder
herkenning, of een herkenning zonder rij, is een fout. Met de leerdoelen in
de config stelt de docentweergave een cijfer voor: de docent kiest de
denkvaardigheid, de nakijker stelt de moeilijkheid voor (gevorderd alleen bij
een gevorderd concept in élk onderwerp dat gevorderde concepten heeft; een
onderwerp zonder telt daar niet mee, en de reden noemt dan welke wel), en
cijfer en zin komen in de PDF. Met `gevorderdInGroepen` (`{ "2": { "play": 2 } }`)
vraagt gevorderd op dat niveau gevorderde concepten in minstens zoveel groepen
van het onderwerp, zodat één startmenu op play niveau 2 nog geen gevorderd is.
Expert telt voor het cijfer als gevorderd en heeft geen kolom in de cijfertabel; de pagina van een niveau met expert (`heeftExpert`) zegt dat expert vooral dient om te laten zien dat je meer kunt dan het lesmateriaal. Een niveau kan ook met een tentamen worden afgesloten (`tentamen` in het bestand, bij Algoritmiek niveau 2): dan heeft een rij op dat niveau een lijst manieren om het te kennen in plaats van een moeilijkheid, en zet de plugin bij elke manier de les uit de map van het concept waar je hem oefent; de pagina van dat niveau legt het tentamen uit, met de bron bij vakdidactiek. Een rij met `null` op het tentamenniveau staat daar niet op (`onderwerpenOpNiveau`), zoals de projecten van niveau 1 bij Algoritmiek. Op een niveau kunnen de onderwerpen ook projecten zijn (`projecten` in het bestand, bij Algoritmiek niveau 1: de projecten van CS50 AI): een deel maakt iedereen, en uit de rest kies je (`keuze`): een aantal voor basis en nog een aantal erbij voor gevorderd, waarbij een project voor twee kan tellen. Bij Algoritmiek is basis Shopping, Tic-Tac-Toe en één naar keuze, en gevorderd nog één. De moeilijkheid van een rij volgt het project (een rij van een keuzeproject is gevorderd: geen ervan is voor iedereen verplicht), en de pagina van dat niveau toont blokken met een balk (het label en de regel) en de projecten als kaarten met hun concepten als lijst: eerst Python, dan Basis, dan Keuze. Elke kaart draagt zelf ook het label, want zes gelijke projecten onder elkaar met alleen een kop ertussen lieten niet zien wat bij wat hoorde (`projectenOpNiveau`, `Niveau.test.tsx`). Een rij die bij geen project hoort (Python) zegt met `gebruiktIn` voor welke projecten je het concept nodig hebt (verplicht; de build stopt zonder); de pagina zet dat bij het concept ("Voor elk project", "Voor PageRank, Nim en Degrees"), en een kaart noemt alleen wat dat project erbij heeft. Eén blok "Python gebruik je in elk project" klopte niet: dictionaries zitten niet in Tic-Tac-Toe. Bij Algoritmiek hoort een concept bij een project als de lessen van zijn fase het in vijf regels code of meer gebruiken (`docs-tests/leerdoelen.test.ts` van de cursus telt dat na, zonder tekst en commentaar). Het overzicht en de pagina van dat niveau zeggen in een eigen vak (`ProjectenUitleg`) wat je maakt, waar je op beoordeeld wordt en dat de lessen de weg naar een project zijn, met `hulp` en `route` uit het bestand voor hoe de cursus ze noemt en waar de route staat. Een review vond wat geen test zag: de blokken heetten `.groep`, en die klasse bestond al, zodat de vergelijkpagina van vijf andere cursussen een kader om elke groep kreeg (`opmaak.test.ts` houdt de klassen nu uit elkaar); op papier stond de balk van een blok los van zijn kaarten; en "die lessen tellen niet mee, je docent kijkt naar je project" sprak de uitleg van het cijfer tegen; de nakijker kent zo'n niveau nog niet en stopt erop.
Een bron noemen we alleen als vakdidactiek hem uitlegt: elke bron in
`bloom.json` wijst naar een pagina onder `/bronnen/` van de didactiek-site, met
dezelfde paper (`leerdoelen.test.ts`). Bij Bloom is dat de kernpaper van
Krathwohl (2002).
Hoe je een rij of een niveau toevoegt: `packages/shared/leerdoelen/README.md`.
Het voorstel kijkt naar de onderwerpen, en als een leerroute er maar één
heeft naar de groepen daarin (`voorstelOnderdelen` in `packages/checker`;
fullstack niveau 1 en 2). Voor elke moeilijkheid telt een onderdeel
met concepten op precies die moeilijkheid; toegepast mag ook een moeilijker
concept zijn. Een groep met alleen expert telt voor gevorderd dus niet mee:
eerst wel, en dan vroeg gevorderd op fullstack niveau 1 een htmx-verzoek en
een path parameter, en vielen gevorderd en expert samen. Is een moeilijkheid ergens alleen met een vinkje te
halen, dan zegt het voorstel dat. Een gekozen moeilijkheid geldt alleen op de
leerroute waarvoor de docent hem koos (`moeilijkheidRoute`), en de PDF noemt
niveau, voorstel en reden.
Wat niet van de leerling is, telt niet mee: een venv (ook als hij `env`
heet), een reservekopie (`… - kopie`, `backup`), een bibliotheek
(`bibliotheek` in de config: addons van Godot, `lib/` van robotica,
`controleer.py` van fullstack) en commentaar (`commentaar`: per
bestandssoort de taal, `packages/checker/src/commentaar.ts`). Verder kent de
config `perBestand` (een drempel in één bestand), `soorten` (het aantal achter
een concept is het aantal verschillende onderdelen, met hun naam zoals in het
bestand: de nieuwe nodes van Godot), `metCommentaar` (een concept
over commentaar) en `detectieVoor` (een herkenning die van het project
afhangt, zoals de namen van de autoloads).

**De PDF van de nakijker vraagt eerst waar hij moet komen, en wordt dan pas
gemaakt** (`bewaarPdf` in `packages/checker/src/Checker/exportPdf.ts`, issue
218). Chrome en Edge openen het venster Opslaan als alleen binnen een paar
seconden na een klik: in Chromium gemeten opent het tot vier seconden erna, en
geeft het na zes seconden een SecurityError. Eerst kwam het venster ná het
maken van de PDF. Met tien telefoonfoto's op een trage computer was dat 6,7
seconden na de klik, en de docent zag alleen "Het opslaan als PDF is mislukt".
Nu komt het venster binnen 30 ms. Weigert de browser het venster toch, of lukt
het schrijven niet, dan komt de PDF als gewone download. Zet dus niets dat
tijd kost (een import, een render) tussen de klik en `bewaarPdf`. De oorzaak
van een mislukte export staat in de melding en in de console (`PDF maken
mislukt:`). `exportPdf.test.ts` pint de volgorde en de terugval vast; dat een
echte browser het venster weigert, speelt node niet na.

**De melding zegt waar de PDF staat** (issue 225, "werkt voor alle stappen
behalve het opslaan van het bestand"). Eerst stond er "PDF opgeslagen" ook na
een download, en dan zocht de docent hem waar hij het bestand had gekozen.
`bewaarPdf` geeft nu `{ plek: 'gekozen' }` of `{ plek: 'downloads', reden }`
terug, en `meldingNaBewaren` maakt er de zin van: bij een download de map
Downloads, waarom het gekozen bestand niet lukte, en dat de browser downloads
kan tegenhouden (een beheerde schoolcomputer). Of een download aankomt, ziet
de pagina niet. Het adres van de download blijft een minuut geldig
(`DOWNLOAD_BEWAREN_MS`): Firefox en Safari halen hem soms pas na de klik op.
Op Linux in Chromium, met het echte venster Opslaan als onder Xvfb, schreef de
nakijker een PDF van 471 KB; de fout van het issue kwam daar niet terug.

**Elke pagina van de PDF zegt van wie hij is**: een kopregel met de naam van
het bestand (cursus, datum, leerling) en "pagina 2 van 3" (`kopregel` in
`exportPdf.ts`). De browser tekent die regel in het plaatje van de pagina,
niet jsPDF: de letters van jsPDF kennen alleen Latin-1, en "Şükrü" kwam er
verminkt in. Een kop in het laatste zesde van een pagina begint de volgende
pagina (`knipPunten` met de plek van elke h2 en h3, gemeten in de kloon van
html2canvas). Wie dit in Chromium op Linux naspeelt: zonder UTF-8-locale
(`LANG=C.UTF-8`) heet een download met een naam als Zoë "download"; dat ligt
aan de machine, niet aan de nakijker.

## De algemene nakijker

Een nakijker van een cursus zegt welke concepten uit de tabel van de docent
een leerling toepaste. Bij een vrij project (de meesterproef: een model in
Blender, een programma in C++ of C#) is er geen tabel. De algemene nakijker
(`packages/checker/src/algemeen.ts`, `algemeneConfig`) heeft daarom geen
concepten, en toont op de plek van de tellers het projectoverzicht
(`overzicht.ts`, `Checker/Overzicht.tsx`): een zin, per soort bestand het
aantal, de regels en het commentaar, en in een uitklapblok elk bestand. De
rest is de engine van de cursussen: de upload, de beelden, Code bekijken,
vragen voor het gesprek, opmerkingen en de PDF. Een cijfer stelt hij niet
voor; zonder leerdoelen kan dat niet. Een config vraagt het overzicht met
`overzicht: { code, nietEigen }`; een nakijker van een cursus kan dat ook.
Wat vastligt, elk met een test (`overzicht.test.ts`, `algemeen.test.ts`,
`Overzicht.test.tsx`):

- **Een lege regel telt nergens mee, een regel met alleen commentaar is
  commentaar** (`telRegels`, met `zonderCommentaar`). C, C++, C#, Java en hun
  verwanten schrijven commentaar zoals JavaScript; een taal zonder stijl in
  `TALEN` (Lua, SQL) telt geen commentaar en toont een streepje.
- **Wat een programma zelf aanmaakt, is van niemand** (soort `gebouwd`): de
  mappen `bin`, `obj`, `Debug`, `Release` en `x64`, een `.exe`, de `.blend1`
  van Blender. Een `.obj` is in zo'n map een objectbestand van de compiler,
  en overal anders een 3D-model. Een lockfile en een meegeleverde bibliotheek
  tellen ook niet mee (`bibliotheek`).
- **Een project zonder code is geen fout.** Met een overzicht vervalt de
  melding "Geen leesbare codebestanden gevonden": een project in Blender
  heeft geen code, en het overzicht zegt dat zelf.
- **Zonder concepten geen niveautegels**, en de lege lijst met vragen wijst
  naar Code bekijken en Alle bestanden, niet naar "een concept".
- **Elke video is een opname, en een map screenshots telt op elke diepte**:
  in een vrij project is er geen regel voor waar de beelden horen.

- **De leerlingpagina past op één scherm** (`compact` in de config, op
  verzoek van de opdrachtgever). De uitleg staat onder het uploadvak tot er
  iets is geüpload (`voorUpload` van `<Checker>`) en maakt dan plaats voor het
  rapport: het uploadvak wordt één regel, en het overzicht en de beelden
  staan naast elkaar. Elk van die twee vakken is zo hoog als er op het scherm
  over is tot de footer (`vakHoogte.ts`) en schuift zelf als zijn inhoud
  hoger is: een project met veel soorten bestanden, of Alle bestanden open.
  De zin bij een project zonder beelden zegt zelf wat de leerling doet (een
  map `screenshots`), want de uitleg is dan weg. Op een telefoon staat alles
  onder elkaar, en schuift een brede tabel in zijn sectie in plaats van de
  pagina. `Compact.test.tsx` legt vast wat er wanneer staat; of het past,
  meet alleen een browser.
- **Ook de docentpagina past op één scherm** (dezelfde `compact`, op verzoek
  van de opdrachtgever: nergens scrollen). Beoordelingen, rapport, vragen en
  opmerkingen stonden onder elkaar, 1981 pixels na een upload. Nu is er één
  onderdeel tegelijk in beeld, met een rij knoppen erboven: Beoordelingen (de
  lijst naast het uploadvak), Project (het overzicht naast de beelden),
  Vragen, en Opmerkingen en PDF. Een beoordeling die opengaat, toont het
  project. De naam van de leerling en Code bekijken staan in de rij met
  knoppen: onder elkaar boven het rapport viel de laatste regel van het
  overzicht buiten zijn vak. Een onderdeel dat dicht is, blijft in de DOM
  (`data-dicht`): wat de docent typte blijft staan, en in de PDF staat elk
  onderdeel, onder elkaar en heel (`.exporting` in de opmaak). De regel die
  een onderdeel verbergt, staat ná het raster van de vakken; ervoor verloor
  hij, en stond de lijst over het project heen. Het element om de nakijker
  is state en geen ref: achter het docentwachtwoord bestaat het pas na het
  ontgrendelen, en zonder nieuwe meting hield een vak zijn noodhoogte en
  schoof het uploadvak in zijn eigen vak. De nakijkers van de cursussen
  (zonder `compact`) zijn niet veranderd. Met veel vragen of veel
  beoordelingen schuift het vak van dat onderdeel, niet de pagina.

De meesterproef gebruikt hem als Project checken (`/project-checken`, en
`-docent` voor de docent). In Chromium nagespeeld met een map en met een zip
(C++, C#, een `.blend`, een build en twee schermafbeeldingen): het overzicht
voor leerling en docent, een bestand openen in de code, en de PDF. Het
venster Opslaan als opent niet in een browser zonder scherm; de PDF is via
de gewone download gemaakt. De leerlingpagina is gemeten op 1280×720 en
1366×768, licht en donker, vóór de upload, erna en met Alle bestanden open:
`scrollHeight <= innerHeight`, en het overzicht van het proefproject is heel
te zien zonder dat zijn vak schuift. Op 390 pixels breed schuift de pagina
niet zijwaarts. De docentpagina is op dezelfde maten gemeten: het slot, vóór
de upload, elk van de vier onderdelen erna, en Vragen met een vraag erin. De
PDF van die beoordeling (via de download) bevat het overzicht, de beelden, de
vraag en de opmerkingen.

## Begrippen

Een cursus met moeilijke woorden heeft `src/begrippen.json`: per begrip een
`id`, de `term`, de `vormen` waarop hij in de tekst staat (meervoud erbij), een
`kort` van één zin (tussen backticks is code) en de `les` die het uitlegt, met
eventueel een `anker`. `createConfig` ziet het bestand en zet
`packages/shared/plugins/begrippen.js` aan. Een remark-stap zet bij het bouwen
het eerste voorkomen van elk begrip op een pagina in `<Begrip id="…">`: alleen
in lopende tekst (`.md` en `.mdx`), niet in code, koppen, links, tabellen,
cursief, een `<summary>` of een andere component, en niet op de les die het
begrip zelf uitlegt. Een tabel niet, omdat Infima hem zelf laat schuiven en het
kadertje daarin half wegviel; cursief niet, omdat daar de Engelse voluit-vorm
van een afkorting staat (*secure shell*). Een klik of
tik opent een kadertje met de uitleg en links naar die les en naar de
woordenlijst; het woord is zelf geen link, want een les met een oefenterminal
verliest zijn werk als je de pagina verlaat. `woordenlijst` in het bestand is
het doc-id van de pagina met `<Woordenlijst />` (alle begrippen op alfabet, met
een zoekveld); `overslaan` noemt pagina's zonder tooltips (de cheatsheet: zijn
zoeker leest de tekst van een item, ook die van een kadertje). Beide
componenten staan in `MDXComponents` van de site. `begrippen.test.ts` eist per
cursus dat elke les bestaat, het begrip noemt en het anker heeft, en dat elk
begrip ergens in lopende tekst staat; een woord dat alleen als code voorkomt
(`localhost`) hoort er dus niet in. Een `les` is een les die het begrip echt
uitlegt, niet een die het alleen gebruikt; legt geen les het uit (een poort),
dan krijgt het begrip geen les. Schrijf de uitleg zo dat hij klopt op elke
plek waar het woord staat: "vingerafdruk" is in 2.1 de hash van een wachtwoord
en in 7.2 die van een computer. Het gedrag van het kadertje pint
`components/Begrip/Begrip.test.tsx` vast; of het binnen beeld blijft, meet
alleen een browser. Linux heeft de eerste
(`sites/informatica/linux/src/begrippen.json`).
