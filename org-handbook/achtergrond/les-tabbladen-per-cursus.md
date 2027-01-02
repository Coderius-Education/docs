# Les-tabbladen: wat elke cursus en elke review erbij bracht

Achtergrond bij de root-`CLAUDE.md`: waarom een regel er is, wat er gemeten is en wat
eerder misging. De regels zelf staan daar.

**Wat robotica erbij bracht** (november 2026; alle 398 schermen passen op 1280×720 en 1366×768). De cursus heeft drie
docs-plugins (`docs/`, `lego_auto/`, `golfbot/`), delen die twee pagina's
importeren, blokprogramma's, aansluitschema's en bouwstappen. Daarvoor is dit
in de gedeelde stap en de onderdelen gekomen, elk met een test:

- **Elke docs-plugin krijgt de stap** (`metLesTabsInPlugins` in de config),
  niet alleen die van het preset.
- **Een deel** (een bestand of map met `_` vooraan, bij robotica
  `docs/onderdelen/_delen/`) krijgt geen tabbladen: het staat in een tabblad
  van de pagina die het importeert. Het krijgt wel stappen van zijn
  `###`-koppen (`deelMetStappen`) en dezelfde naast-elkaar-regels.
- **Een les zonder tabbladen** (één sectie, of alleen een deel) krijgt de
  marker `data-les-zonder-tabs` en daarmee dezelfde kop en breedte als de
  lessen eromheen: geen kruimelpad, een kleine titel, geen lege kolom rechts.
- **Een les die met een inleiding én een leerdoel begint**, heeft die twee
  samen als eerste tabblad (`opening`).
- **Een plaatje met de tekst erna staat naast elkaar** (`plaatjesNaastTekst`,
  `<LesVoorbeeld beeld>`): het aansluitschema met de pinnen, een
  blokprogramma met zijn uitleg, de sensorsimulator met zijn vragen. Een kort
  codeblok na die tekst gaat mee.
- **Drie of meer plaatjes achter elkaar zijn een reeks** (`<LesReeks>`): één
  tegelijk, met Vorige en Volgende, zoals in een bouwboekje. Elk plaatje staat
  in de HTML van de build.
- **Code met wat hem toelicht staat naast elkaar** (`toelichtingNa`): een
  lijst of een waarschuwing, met hooguit een alinea ertussen; een tabel
  alleen naast code van zes regels of meer (naast een fragment brak elke
  cel); een programma van meer dan zestien regels ook met alleen een alinea. Code met
  alleen een alinea eronder blijft lopende uitleg. Code met `**Vraag:** …` en
  de tip en oplossing eronder staat naast de vraag; `**Code A:**` en
  `**Code B:**` staan naast elkaar als bestanden. De code krijgt de breedte
  van zijn langste regel, tussen veertig en zeventig procent (ook in
  `<CodeUitleg>`); past een regel daar niet in (meer dan 66 tekens,
  `pastNaast`), dan blijft de code over de volle breedte. Op een vaste
  helft was de importregel van leaphymicropython afgesneden, en in
  `inline-onclick` van web de helft van een regel. En alleen als het scherm
  er korter van wordt (`naastIsKorter`, een schatting uit de lengte van de
  code en de toelichting): één regel code naast een lijst, een alinea en een
  info-blok in een kolom van dertig procent was in `events` van web 214
  pixels langer dan onder elkaar. Twee bestanden met een
  regel van meer dan 46 tekens staan iets kleiner (`bestanden="smal"`).
- **Een lange rij opdrachten** (negen tabbladen of meer, vier opdrachten
  achter elkaar) toont na de eerste alleen het nummer (`kort` op `<LesTab>`,
  `korteOpdrachten`); het label blijft voor de knop Volgende en een
  schermlezer.
- **Uitleg die samen meer dan acht stappen heeft**, blijft losse tabbladen
  (`voegUitlegSamen`), zolang de rij tabbladen kort is.
- **Een stap die "Stap 2: Kies een pin" heet**, heeft "Kies een pin" als
  label (`stapLabel`): de stappen hebben al een nummer. Een tabblad heet met
  `stapNaam` ook naar zijn naam (sinds december 2026 ook in robotica; zie Namen
  van tabbladen en stappen). De eerste stap van een sectie met een dubbele punt in de kop heet
  naar het stuk erna (`basisLabel`).
- **`<CodeUitleg>` zet in een tabblad de uitleg naast de code**, en schuift
  het codevak naar de regel die oplicht.
- **Iets onder een codeblok** (de link Open in de editor van robotica) zet
  `--les-codevak-af` op zijn hoogte: het vak van een lang programma is dan
  zoveel lager. Het codeblok met zijn link is één element, geen fragment:
  in een `<LesVoorbeeld>` is elk kind een kolom.
- Een onderdeel van een site past zich zelf aan met `useInLesTab()`: de
  kaart `<Probleem>` is in een tabblad dicht tot je hem aanklikt, een
  blokprogramma (`Blokken`) schaalt ook op de hoogte van het scherm.

Het meetscript loopt de hele build af, niet alleen `build/docs`. De rij
tabbladen moet op één regel passen; de rij stappen doet dat op een breed
scherm tot en met acht stappen vanzelf (zie Wat een doorloop van fullstack
als leerling vond).

**Passen is niet genoeg.** Een review van robotica als leerling vond wat
"past op het scherm" niet ziet: een aansluitschema op 128 bij 240 pixels,
code die zijwaarts was afgesneden, een script van 46 regels in een vak van
twaalf, en een vraag in een dicht blok. Sindsdien:

- **Wat er op het scherm over is, gaat naar het codevak of het plaatje**
  (`components/LesTabs/speling.ts`, aangeroepen na elke wissel van tabblad of
  stap, een plaatje dat laadt en een andere maat van het venster): eerst een
  codevak dat schuift, anders het plaatje naast zijn tekst. Niet op een
  telefoon, niet met een tip of antwoord open, en niet in een paneel met een
  oefenveld: dat neemt de ruimte zelf, en `meetRuimte` zet daarvoor
  `data-heeft-veld` op het paneel.
- **Een klik op een plaatje dat kleiner staat dan het is, toont het groot**
  in een `<dialog>` (`components/LesTabs/Vergroot.tsx`); Enter werkt ook.
  Niet voor een plaatje in een knop of een link.
- **Op een telefoon heeft een plaatje in de lestekst geen plafond**: daar
  scrolt de leerling toch. Het doelplaatje in een oefenveld houdt het wel.
- **Het tabblad Uitleg heet `les-uitleg`** als een kop verderop op de pagina
  al het id `uitleg` heeft, ook een `###`: een stap is ook een adres.
- **Een link naar een doel dat al in beeld is, scrolt niet.**
- **Een opdracht met code en `**Vraag:**`, zonder veld, heeft de werkvorm
  voorspellen**; "Probeer het zelf" is aanpassen.
- **Het meetscript meldt ook** code die zijwaarts is afgesneden, een
  programma in een vak dat schuift (met hoeveel regels er te zien zijn),
  plaatjes onder een derde van hun grootte zonder vergroting, en dubbele
  id's op een pagina.

**Wat een tweede doorloop als leerling vond.** De eerste doorloop keek of
elk scherm te gebruiken was; de tweede las de lessen van voor naar achter en
klikte op elke knop Volgende. Sindsdien:

- **De knop Volgende kijkt naar wat in beeld is.** Stappen in een
  uitklapblok doen niet mee (een deel dat een les in een `<details>`
  importeert, heeft eigen stappen: in Deel 5 van de Lego-auto deden twee
  klikken niets). Een reeks plaatjes die nog niet uit is, gaat voor: de knop
  zegt "Volgende: plaatje 2 van 10" en gaat pas na het laatste plaatje naar
  de volgende stap (`ReeksContext`, en `OpenContext` in `paneel.ts`: een
  reeks in een stap die dicht is, doet niet mee).
- **Een stap heeft geen nummer in zijn kop.** De knop nummert al, en een
  stap Vooraf of De basis schuift de telling op: "Stap 1: kies de juiste
  interpreter" stond onder knop 2. Een tabblad dat "Stap 2" heet en zelf
  stappen heeft, maakt "zie stap 2" dubbelzinnig. De Lego-auto houdt `## Stap
  N: …` als lesformat, maar met `stapNaam` heet zo'n tabblad naar zijn naam,
  en de tekst verwijst ook naar die naam.
- **Het label Klik om te vergroten** staat op de hoek van het plaatje zelf
  (`data-vergroot-vak` op het element eromheen, met `--vergroot-x` en
  `--vergroot-y`), ook bij een `<figure>` of in een reeks, en niet waar het
  venster het plaatje niet groter kan tonen (een telefoon). Het venster
  opent op de plek waar geklikt is: een staand schema is vergroot drie keer
  zo hoog als het scherm.
- **`<CodeUitleg>` opent een lang programma op de eerste regel met uitleg**
  (`useInBeeld`), één keer: "twee wijzigingen in je loop" met regel 1 tot 15
  van 35 in beeld liet de nieuwe regels niet zien.
- **Tussen 997 en 1200 pixels** (een iPad liggend) is de les 690 pixels
  breed. Code met iets ernaast staat daar in een flex-rij die breekt als de
  langste regel niet past, en het codevak begint lager. Op 1024×768 is geen
  code meer afgesneden (dat was op 22 schermen van robotica zo) en passen
  374 van de 398 schermen; de maat waarop elk scherm moet passen blijft
  1280×720.
- **Het meetscript wacht op het lettertype** (`document.fonts.ready`): met
  het reservelettertype telde het één regel tabbladen waar er twee stonden.
- **Lezen vindt wat meten niet ziet**: een lampje met de verkeerde kleur,
  een sensor zonder aansluitschema, een controlevraag over pinnen die nog
  niet genoemd waren. Een doorloop leest dus ook.

Bekende nadelen: Ctrl+F vindt geen tekst in een tabblad dat niet open staat,
bij een link naar een kop is heel kort het eerste tabblad te zien, Matomo telt
een tabblad niet als bezoek, en de begrippen-stap markeert het eerste
voorkomen op de pagina, ook als dat in een later tabblad staat. Een lang
programma schuift in zijn vak, ook met de vrije ruimte erbij: van een script
van 46 regels zijn er vijftien te zien.

**Wat fullstack erbij bracht** (november 2026; alle 1330 schermen passen op
1280×720 en 1366×768). De cursus heeft 148 lessen zonder oefenveld: uitleg,
code met een bestandsnaam erboven (`<Bestand pad>`), een blok `<Gelukt>` en
meerkeuzevragen. Bij de eerste meting pasten 801 van de 1054 schermen.
Daarvoor is dit in de gedeelde stap en de onderdelen gekomen, elk met een
test:

- **Een controlevraag is een eigen stap** (`vragenAlsStap`): een
  `<Voorspel soort="Controlevraag">` aan het eind van een stap met code en
  een succesmoment is zelf driehonderd pixels hoog. De stap heet
  Controlevraag (de tweede in een tabblad Controlevraag 2), met een eigen
  adres. Alleen als er iets vóór staat dat een scherm vult, en erna alleen
  nog wat bij de vraag hoort.
- **De bestanden waar een voorspelvraag over gaat, staan samen links van de
  vraag** (`heeftLabel`), en twee korte bestanden met een `<Bestand>`-label
  zonder vraag staan naast elkaar (alleen als elke regel in de halve breedte
  past, 58 tekens).
- **Code naast een vraag of naast zijn uitvoer krijgt de breedte van zijn
  langste regel** (`.metVraag`: veertig tot zesenzestig procent;
  `.voorbeeld`: veertig tot zeventig, de uitvoer krijgt de rest). Op een
  vaste helft was bij twaalf voorspelvragen het eind van een regel
  afgesneden.
- **Een regel code staat heel op één regel.** De opdrachtgever wil geen
  regel die afbreekt of zijwaarts buiten zijn vak valt. Past de langste regel
  van een blok niet, dan maakt `components/LesTabs/pasCode.ts` de letters van
  dat blok kleiner, tot 80% (11,8 pixels). Het draait na elke wissel van
  tabblad of stap, een klik (een uitklapblok), een andere maat van het
  venster, en als het lettertype van de code geladen is: dat laadt pas als
  er code in beeld komt en is breder dan wat er tot dan staat. Op een pagina
  zonder tabbladen doet de clientmodule `codeOpElkePagina.ts` het
  (`createConfig` zet hem aan bij `lesTabs`). Code naast de uitleg van een
  `<CodeUitleg>` krijgt pas een bredere kolom (74%, `data-code-breed`) als
  kleinere letters niet genoeg zijn: met een altijd bredere kolom was de
  uitleg zo smal dat het scherm langer werd. Past een regel ook dan niet
  (`data-code-breekt`), dan breekt alleen een blok zonder taal af (een
  foutmelding, uitvoer van de terminal: die breekt in een terminal ook af),
  en in `<CodeUitleg>` een regel met zijn nummer ervoor (het vervolg springt
  vier tekens verder in, `--inspringing`); dat laatste komt op 1280 pixels
  niet meer voor. Wat met de kleinste letters niet past, hoort korter in de
  les: op 1280 pixels passen er 84 tekens naast de uitleg en 123 over de
  volle breedte. In fullstack zijn 55 regels herschreven (een functiekop met
  elke parameter op een eigen regel, een dictionary over meer regels), overal
  dezelfde regel op dezelfde manier, en `schermen.test.ts` houdt de lengte
  vast. Kleinere letters maken een blok ook lager: een programma dat eerst
  in zijn vak schoof en mocht krimpen, is dan heel te zien en krimpt niet
  meer, dus meet na zo'n wijziging opnieuw. Het meetscript meldt afgesneden
  code, afgebroken regels en de kleinste letters per scherm.
- **Een codeblok dat heel te zien is, levert hooguit een paar regels in**
  als het scherm anders net niet past (`NOODGREEP` in `speling.ts`, tachtig
  pixels, en nooit onder acht regels); een vak dat al schuift, geeft toe tot
  acht regels. `<CodeUitleg>` krimpt als één rij.
- **Uitleg met meer dan acht stappen blijft alleen losse tabbladen als de
  rij past** (`rijPast`: 32 pixels per tabblad plus 7 per letter).
- **In een paneel** heeft een tabel lagere rijen, staat het label van een
  voorspelvraag vóór de vraag op dezelfde regel, en breekt de knop Volgende
  af (een stap heet in Er gaat iets mis naar de foutmelding; op een telefoon
  schoven acht schermen daardoor zijwaarts).
- Een onderdeel van de site past zich zelf aan met `useInLesTab()`:
  `<Gelukt>` zet het vinkje en "Lukt het niet?" op één regel.
- **De tabel `<Werkvormen />` telt ook wat in een stap zit**
  (`plugins/werkvormen.js`): een `<Voorspel soort="Controlevraag">` is
  controleren en geen voorspellen, en een opdracht met zijn werkvorm in de
  kop ("Opdracht 3: Investigate - …") telt als die werkvorm. In fullstack
  is Opdrachten één tabblad met de vijf stappen van PRIMM erin; zonder deze
  regel ontbraken controleren, onderzoeken en zelf maken in de handleiding.

En in de lessen: zo'n tweehonderd `###`-koppen erbij (Het script draaien, De
uitkomst, Test jezelf), de tip boven `## Opdrachten` eronder (dan is hij de
stap Vooraf en niet het eind van de uitleg), kortere koppen voor de rij
tabbladen met het oude adres als vast id, en `les_tabs: false` op de
pagina's waar je zoekt, print of afvinkt. Wat een auteur hieruit meeneemt:
in een volle rij stappen wordt een lange naam ingekort, dus houd de
koppen kort; en een lange foutmelding of een FOUT/GOED
van tien regels maakt een fout in Er gaat iets mis te lang, dus toon alleen
de regel die verandert.

**Wat een doorloop van fullstack als leerling vond** (november 2026; alle
1366 schermen passen op 1280×720 en 1366×768, ook na het antwoord op elk
van de 180 vragen). De doorloop beantwoordde elke vraag en klikte op elke
knop Volgende in 26 lessen. Sindsdien:

- **Een scherm met een vraag past ook na het antwoord.** `<Voorspel>` maakt
  in een tabblad zelf ruimte: de regel "Kies wat jij denkt" is weg zodra er
  gekozen is; de reden bij een fout antwoord staat in de rij van dat antwoord
  (het kader blijft voor een schermlezer, in de live-regio); na het goede
  antwoord staat alleen dat antwoord er nog, met een knop Toon de andere
  antwoorden; en is elk fout antwoord geprobeerd, dan vallen de eerdere foute
  weg. De terugkoppeling en de uitleg staan in één vak (`data-voorspel-na`)
  dat `speling.ts` laat schuiven als het scherm dan nog te lang is. Bij
  twintig van de dertig vragen viel de uitleg of de knop Volgende eerst
  onder de rand.
- **De link naar de volgende les staat alleen op het laatste scherm.**
  Die link zegt ook "Volgende", was groter, en stond op 139 van de 226
  schermen in beeld; wie erop klikte, sloeg de rest van de les over. Sinds
  november 2026 staan Vorige en Volgende samen in één rij onderaan elk
  tabblad (`data-les-verder`): Vorige gaat een stap of tabblad terug, en op
  het eerste scherm naar de vorige les; Volgende op het laatste scherm naar
  de volgende les. Eerst stond Vorige (de vorige les) onder het paneel, op
  een andere hoogte dan Volgende, en op een pagina zonder tabbladen weer
  naast hem. De vorige en de volgende les komen uit de paginator van
  Docusaurus (`theme/DocPaginator`, een wikkel die ze in
  `components/LesTabs/buren.ts` zet): `useDoc()` gooit in het gedeelde
  pakket, dat een andere kopie van de docs-plugin ziet dan het thema. Ze
  staan er dus pas na het laden. De rij blijft op een breed scherm één
  regel: past hij niet (de smalle kolom naast de oefenterminal), dan eindigt
  de naam bij Vorige op een beletselteken. De knop Volgende heeft
  `data-les-volgende`, en `VOLGENDE_KNOP` vindt alleen hem: niet Vorige, en
  niet de link naar de volgende les (een Enter daar verlaat de pagina).
  Een les eindigt daarom niet met een regel "Door naar [les](…)": die zei
  hetzelfde als de knop eronder, in 491 lessen van vijf cursussen
  (`links-in-lestekst.test.ts`). Wijkt de weg af van de sidebar, zeg dan
  waar je daarna verdergaat ("Na het hoofdstuk PageRank ga je verder met …").
- **Het hele bestand na de les is het laatste tabblad** (`standTab`). Een
  `<details>` met de summary "Zo ziet je `main.py` er nu uit" wordt een
  tabblad `main.py` met het bestand open, werkvorm controleren. In de bron
  sluit het de pagina af; in tabbladen stond het in de stap waar het
  toevallig onder viel (bij 24 lessen onder de laatste opdracht, bij vier
  onder één fout). Een summary direct onder `<details>`, zonder lege regel,
  leest MDX als tekst in een alinea: `heeftSummary` vindt hem daar ook.
- **Een controlevraag staat niet naast commando's voor de terminal**
  (`isOpdrachtregel`): hij stond naast `git add`, `git commit` en `git push`
  en was daardoor geen eigen stap.
- **`<Voorkennis>` met één alinea opent het eerste tabblad, als dat scherm
  er ruimte voor heeft** (`hoogteScherm`, een schatting uit de bron, geijkt
  op de meting: tot 470 pixels paste het, vanaf 480 niet). Anders is het een
  eigen scherm dat Vooraf heet; die stap telt niet mee voor de grens van
  acht stappen in `voegUitlegSamen`.
- **Eén tabblad Opdrachten is een opdracht** (werkvorm aanpassen; het had
  het icoon van uitleg, net als 75 van de 96 tabbladen in de doorloop). De
  uitleg ervoor is daardoor ook in de lessen zonder Er gaat iets mis één
  tabblad Uitleg met stappen. Er gaat iets mis blijft vóór zo'n tabblad
  staan (`isVerzameltab`): de leerling bouwt in de uitleg al mee.
- **De rij stappen staat op een breed scherm zo lang mogelijk op één
  regel.** Een tweede regel kostte elk scherm van dat tabblad veertig
  pixels, en met de uitleg van elke les als één tabblad stond hij er in 41
  tabbladen van fullstack. Past de rij niet, dan krijgt elke knop een gelijk
  deel van de rij, maar nooit meer dan zijn naam breed is: een korte naam
  blijft heel, een lange eindigt op een beletselteken (`.stapLabel`). De
  stap die open staat, heet voluit, en de titel van een knop geeft de hele
  naam. Een knop wordt niet smaller dan zijn nummer met een teken of vijf
  (5,5rem): past de rij dan nog niet, bij negen stappen of meer, dan komt
  er een tweede regel. In fullstack is dat nog in twee tabbladen zo. Op een
  telefoon schuift de rij, zoals eerst. Dit geldt voor elke cursus met
  tabbladen.
- **Een controlevraag na twee lange alinea's is ook een eigen stap**
  (`LANGE_INLEIDING`, vierhonderd tekens): het scherm paste, tot je
  antwoordde.
- **Een oefenveld in een stap die dicht is, houdt de open stap niet tegen.**
  `speling.ts` deed niets in een tabblad met een oefenveld, ook niet in de
  stappen zonder veld: het tabblad kreeg de markering van het veld. Het veld
  heeft nu een eigen markering (`data-les-veld`), en alleen een veld dat te
  zien is, telt. Een voorspelvraag in de python-cursus was daardoor na het
  antwoord tachtig pixels te lang.
- **Het meetscript** beantwoordt met `--klik` elke vraag, een antwoord na
  het andere tot het goede, en meet na elk antwoord (`naAntwoord`). Het
  meldt ook of de link naar de volgende les naast de knop Volgende staat
  (`volgendeLes`) en op hoeveel regels een rij stappen staat (`stapregels`).
- **Lezen vond de rest**: een scherm dat begint met "Daarom" of "Daaronder",
  een controlevraag die terugvraagt wat er net stond, een opruimactie die
  alleen in het antwoord stond, een adres in een keuze dat een link werd, en
  drie betekenissen van Er gaat iets mis (het tabblad, de pagina, de link).
  De regels staan in schrijfgids §2; `schermen.test.ts` en `naslag.test.ts`
  van fullstack en `voorspel.test.ts` pinnen ze vast.

**Wat linux erbij bracht** (november 2026; alle 207 schermen passen op
1280×720 en 1366×768). In de lessen van thema 1 tot en met 4 typt de leerling
de hele les mee in één oefenterminal: bij de uitleg, bij de voorspelvraag
("Klik hier als je het hebt geprobeerd") en bij Er gaat iets mis. In
tabbladen stond die terminal alleen op het scherm waar de bron hem had, en
viel er op elk ander scherm niets te typen. Daarvoor is dit gekomen:

- **Een oefenveld naast de les** (`<LesNaast>`, `components/LesTabs/Naast.tsx`).
  De wortel van `<LesTabs>` heeft als laatste kind een lege kolom
  (`data-les-naast`). Een veld met `heleLes` zet zich daarin en staat dan bij
  elk tabblad en elke stap: vanaf 1200 pixels rechts van de tekst (47 procent
  tekst, 53 procent veld), smaller eronder. Een veld zonder `heleLes` (de
  terminal van een opdracht) staat op een breed scherm in de kolom en is
  daar `hidden` zolang zijn eigen scherm dicht is; op een smal scherm staat
  het op zijn plek in de tekst. Het veld van de hele les wijkt voor een eigen
  veld waarvan het scherm open is: het anker van dat veld blijft in het
  paneel en draagt `data-les-naast-open` (een anker in een dichte stap telde
  eerst ook mee, en dan was de kolom leeg).
- **Het veld verhuist zonder opnieuw te mounten.** Het staat in een eigen
  element dat van plek wisselt, en React rendert er met een portal in. Een
  portal die van doel wisselt, mount opnieuw, en dan was het werk in de
  terminal weg; `Naast.test.tsx` telt de mounts. Het verhuist alleen als het
  venster over de grens van 1200 pixels gaat, niet bij een wissel van
  tabblad: een element dat uit het document gaat, is zijn schuifpositie kwijt
  (de terminal van een opdracht stond na elke wissel bovenaan). Een portal
  staat niet in de HTML van de build: een veld daarbuiten verhuist pas na het
  hydrateren. Een veld binnen `<BrowserOnly>` zet in zijn `fallback` een
  `<LesNaastPlek>`, zodat de kolom al in de HTML vrij is en de tekst niet
  verspringt als het veld er komt.
- **De kolom plakt niet** (`position: sticky` maakt een eigen laag, en een
  veld op Groter viel dan onder de navbar) en de wortel is daar een flex-rij,
  geen raster: in een raster plakte de rij tabbladen niet meer onder de
  navbar. `les-tabs.test.ts` bewaakt beide, en dat de opmaak dezelfde grens
  gebruikt als `useBreed`. Een veld zonder knop Groter mag zelf plakken: de
  `LinuxTerminal` doet dat, zodat hij in beeld blijft als een antwoord open
  staat.
- **In de smalle tekstkolom** staat code met iets ernaast onder elkaar en is
  de rand van een codeblok smaller. De rij stappen schuift er, zoals op een
  telefoon, met elke naam voluit. Krimpen liet van een dichte stap eerst
  alleen het nummer over (in les 2.4 moest wie zijn melding zocht elke stap
  openklikken), daarna twee letters, en een rij die wisselde tussen een en
  twee regels liet de tekst bij elke stap verspringen.
- **Een veld dat in een dicht tabblad mount, heeft geen maten.** xterm paste
  zich daar aan op twee kolommen. De `LinuxTerminal` start pas als hij te
  zien is en past zich alleen aan zolang hij te zien is; naast de les neemt
  hij de hoogte die op het scherm over is (`pasHoogte`), zonder
  `meetRuimte`: de vrije ruimte in het paneel is dan niet van het veld.
- **Het meetscript telt de kolom mee**: de onderkant van een scherm is die
  van het paneel of die van het veld ernaast.

In de lessen: achttien `###`-koppen erbij (in de smalle kolom past minder op een
scherm), "de terminal hieronder" heet de oefenterminal, en elke melding van
`mv` zonder map is een eigen fout. De cheatsheet en de hand-outs hebben geen
tabbladen.

**Wat ctf erbij bracht** (november 2026; 49 van de 49 schermen passen). Een
challenge is een korte pagina bij een opgave op een ander platform: een
beschrijving, wat je leert en drie hints. Met zijn vier secties van één of
twee regels werden dat vijf tabbladen die elk bijna leeg waren, terwijl alle
115 schermen "pasten". Passen is dus ook hier niet genoeg: **een sectie van
één regel is geen scherm.** Een challenge heeft nu twee tabbladen, De
challenge en Hints (`src/docs-tests/schermen.test.ts` van ctf). Voor de
docentenhandleiding is er een werkvorm Hints bij gekomen (hulp in stappen:
de hints zijn dicht, en elke hint zegt iets meer), en De challenge telt als
zelf maken.

**Wat de editor-cursus erbij bracht** (november 2026; 70 van de 70 schermen
en 40 van de 40 pagina's zonder tabbladen passen). De cursus bestaat uit
korte stappen, elk een eigen pagina: een paar regels doen, en dan
`## Wat je nu ziet`. Met tabbladen was een stap van tien regels twee of drie
schermen, en moest de leerling doorklikken om te zien of het gelukt was.

- **Een pagina die in haar geheel op één scherm past, heeft geen tabbladen**
  (`lesTabs: { eenScherm: true }`, `pastOpEenScherm`). Een keuze van de
  cursus, niet de standaard: 61 tests met korte voorbeeldlessen gaan uit van
  tabbladen, en in robotica verloren drie pagina's ze. De stap, de plugin van
  de werkvormen en `les-schermen.js` krijgen dezelfde keuze
  (`config.test.ts`). Niet voor een pagina met een plaatje: hoe hoog dat is,
  staat niet in de bron.
- **Een korte afsluiter staat onder het scherm ervoor** (`sluitAan`):
  `## Wat je nu ziet`, en `## Aan de slag` of `## Volgende tutorial` van een
  of twee alinea's. Alleen als ze samen passen, de pagina dan nog twee
  tabbladen heeft en het scherm ervoor geen stappen heeft. De kop gaat mee in
  een eigen element (`data-les-afsluiter`): de opmaak verbergt de kop van een
  tabblad met `> h2`. De docentenhandleiding telt zo'n afsluiter als de
  werkvorm van zijn kop (`plugins/werkvormen.js`).
- **De schatting telt een lijst punt voor punt** (`hoogteMetLijsten`): een
  stappenlijst met een codeblok of een tweede alinea in een punt was tot
  tweehonderd pixels hoger dan `hoogteScherm` schatte. Geijkt op de meting:
  de onderkant van een pagina zonder tabbladen is de schatting plus 75
  pixels per `##` plus zo'n 125.
- **Het meetscript meet een pagina zonder tabbladen als één scherm**
  (`zonderTabs` in de uitvoer): de onderkant van de lestekst tegen het
  scherm. Zonder die meting viel niet op dat zes van de zeven stappen met de
  git-simulator te lang waren.
- **Een oefenveld is even hoog voor en na het oefenen.** De git-simulator
  groeide met elk bestand en elke regel uitvoer: een stap die bij het openen
  paste, was na drie commando's twintig pixels te lang. De zones en de
  uitvoer hebben nu een vaste hoogte en schuiven daarbinnen. Meet een veld
  dus ook nadat je het hebt gebruikt.
- De tabbladen van GitHub en VS Code heten in de tekst "het tabblad op
  GitHub": de pagina heeft nu zelf tabbladen.

**Wat een review van linux, ctf en de editor-cursus vond** (november 2026).
Vier lezers: een op de code, een op ctf en de handleidingen, en twee die
linux en de editor-cursus als leerling doorliepen. Meten liet alles passen;
gebruiken niet. Sindsdien:

- **Een oefenveld is ook te gebruiken.** De git-simulator paste met vier
  regels uitvoer, terwijl `git status` er tien schrijft; vanaf 1280 pixels
  staat zijn terminal naast de zones. De terminal van Linux brak een
  bestandsnaam van `ls` midden door (nu kolommen zoals coreutils), liet je
  met Tab niet meer los (Esc en dan Tab), en bestond niet voor een
  schermlezer (`screenReaderMode`). Een opdracht die is vastgelopen, zegt
  dat (`vast` in `opdrachten.ts` en in de scenario's van de simulator).
- **Een doel kijkt naar wat er echt gebeurde.** Stap 7 van Git basis werd
  groen na `git add .`, terwijl git het bestand bleef volgen; 2.4.a gaf een
  vinkje "met één mv" voor twee regels mv.
- **Code in een uitklapblok** wordt verkleind als het blok open is
  (`toggle`), niet bij de klik: dan is het nog dicht.
- **Een genummerde lijst die doortelt, staat niet naast code**: "5. Druk op
  Enter" las als uitleg bij de naam van een branch.
- **De schatting van `eenScherm` kijkt naar de bron**, en `sluitAan` telt
  mee wat boven het eerste scherm komt.
- **In de lessen**: geen stap heet De basis, alternatieven per systeem
  staan in een uitklapblok en niet als tabbladen die je allemaal door moet,
  de hulp staat op het scherm waar je vastloopt, en een tutorial noemt geen
  branch die een eerdere al verwijderde. Een docentenhandleiding belooft
  alleen wat de cursus overal doet.

Een tweede review van dezelfde lezers vond wat de eerste reparaties
stuk maakten, en wat een melding of doel zegt bij het geval ernaast:

- **Een doel kijkt naar wat er gebeurde, niet naar de vorm op het scherm.**
  Het doel van 2.4.a vergeleek de volgorde van `ls`; met kolommen op een
  telefoon kwam het vinkje nooit (`namen` in `opdrachten.ts`, en
  `opdrachten.test.ts` speelt elk antwoord ook op 20, 36 en 41 kolommen).
  "Met één mv" vraagt één commando dat elke foto noemt (`inEenKeer`); twee
  commando's op één regel tellen niet.
- **Een melding noemt de echte reden**: een absoluut pad is geen "twee
  stappen", hernoemd is niet weg. `opdrachten.test.ts` pint per melding het
  geval ernaast.
- **De simulator volgt git ook naast de les**: `git log` met naam, datum en
  de hele hash, `-n` en `-1`, `commit -m"…"` en `-am`, een lege boodschap,
  `restore --staged`, patronen in `.gitignore`, en geen "not a git command"
  voor wat git wel kent (`COMMANDOS_VAN_GIT`, naast `git help -a` gelegd).
  Elk geval staat in `echte-git.test.ts`.
- **Een CSS-blok voor een groter scherm staat na de gewone regels.** Met
  dezelfde selector ervoor won de gewone regel stil (`simulator.test.ts`).
- **`ls` rekent zoals coreutils**, tot op de grens: een regel korter dan de
  breedte, kolommen van minstens drie tekens, de laatste kolom zonder
  spaties erachter (`nieuw.test.ts` legt het naast `ls -C` van de machine).
- **Een kaart op een overzichtspagina heeft geen emoji** (de wikkel
  `theme/DocCard/Heading`). Docusaurus telt een cijfer als emoji: van
  "3. Acties" maakte hij icoon "3" en titel ". Acties". Komt het icoon uit
  het label, dan krijgt de titel het hele label terug (`titel.jsx`; een
  `.js` in de themamap leest Rspack als script, en de build stopte).
  Sinds Docusaurus 3.10.2 herkent hij een emoji met een regex met de
  v-vlag, die Chrome pas vanaf 112 kent: op een oudere browser uit
  `.browserslistrc` bleef elke overzichtspagina leeg. De herkenning draait
  daarom niet meer: `plugins/geen-emoji.js` zet in de bundel een versie op
  de plek van `emojiUtils.js` die nooit een emoji vindt
  (`geen-emoji.test.ts`, ook voor een volgend bestand met zo'n regex).

Een derde review vond vooral doelen die een goed antwoord afwezen of een
fout antwoord goedkeurden:

- **Een doel kijkt naar wat het commando deed, niet naar zijn tekst.** "Met
  één mv" werd groen na `mv kat.png fotos` en dan `mv *.jpg *.png fotos`:
  het laatste commando noemde alles. De stand heeft nu `voorFs`, het
  bestandssysteem vóór de regel. Elk jokerteken telt (`?` werd afgekeurd),
  en elke foute route in `NIET_GOED` eindigt met een melding die noemt wat
  er gebeurde (`opdrachten.test.ts`). In de simulator telt een doel elk
  commando dat lukte (`gelukt`), en zegt `tip` hoe het nog kan voordat
  `vast` zegt dat het niet meer kan.
- **Het meetscript meet met klassieke schuifbalken** (Windows, 15 pixels),
  en met `--open` met elk uitklapblok open. Een open tip of antwoord dat het
  scherm te lang maakt, schuift in zijn eigen vak (`openBlokInVak` in
  `speling.ts`, sinds algoritmes: daar viel een open tip op elk scherm met
  een veld onder de rand); de terminal naast de les plakt en blijft met zijn
  doelen in beeld.
- **Een rij die zijwaarts schuift, zet de open knop in beeld**
  (`schuifRij.ts`), alleen met `scrollLeft`: `scrollIntoView` schoof ook
  de pagina.
- **Esc en dan Tab in de oefenterminal gaat naar de knop Volgende**, niet
  naar Opnieuw beginnen (een Enter daar wiste het werk). `help` past in een
  terminal van twaalf regels: alleen de namen, en `help ls` voor de uitleg.
- **De simulator speelt hele reeksen naast echte git af**
  (`naast-git.test.ts`): `restore`, `rm --cached`, een weggegooid bestand,
  `commit --amend`, `log` met een revisie.
- **Een onbekende werkvorm in `doet` stopt de build**: een tikfout liet de
  eigen tekst van een cursus stil weg.

Een vierde review keek naar wat de derde opleverde, en naar de nieuwe CI:

- **Met het toetsenbord kom je uit elk oefenveld.** De git-simulator
  onderschepte elke Tab, ook Shift+Tab. Nu zoals de oefenterminal: Esc en
  dan Tab gaat naar de knop Volgende (`VOLGENDE_KNOP`), Shift+Tab gaat
  altijd terug.
- **Een doel kijkt per stap.** Een antwoord op één regel met `&&` of `;`
  geeft dezelfde vinkjes als op losse regels (`naStap`, `verloop` in
  `opdrachten.ts`); 2.3.a gaf er nul. Een melding zoekt de stap waarin een
  bestand verdween (`watGebeurdeMet`): na `rm kat.png` kreeg mv de schuld.
- **De simulator doet wat bash en git doen** met een `;` aan het eind,
  jokertekens zonder aanhalingstekens, spaties in `.gitignore`, de telling
  van `git log -n` en een tikfout ("The most similar command is").
- **Een split maakt een nieuw eerste scherm.** Tekst die "stap 3" van een
  diagram noemde, stond na het splitsen op een ander scherm dan het
  diagram, en een scherm begon met "Daar is `break` voor." Lees na een
  split het nieuwe scherm opnieuw; `DOORGAAND` in `les-schermen.js` is de
  gedeelde lijst openers die op het vorige scherm doorgaan.
- **CI meet zonder stille gaten** (zie Incrementele CI): een package naast
  een les, een wijziging aan alleen de meting, en een pagina zonder
  tabbladen werden niet of half gemeten.

**Wat algoritmes erbij bracht** (november 2026; alle 1124 schermen passen op
1280×720 en 1366×768). De cursus heeft 270 lessen met een eigen oefenveld
(`PyRunner`, met Stap voor stap en verborgen code), een interactief model
(`AlgorithmModel`), een spelboom (`GameTree`) en de route machine learning.
Bij de eerste meting pasten 947 van de 1231 schermen. Daarvoor is dit
gekomen:

- **Het meetscript vindt een les als `les.html`** (`lesVan`): de cursus
  bouwt met `trailingSlash: false`, en vond eerst geen enkele les. De
  meetselectie voor CI houdt het nummer in het adres als de site
  `numberPrefixParser: false` zet (`houdtNummers`): `01-concept` blijft
  `01-concept`.
- **De code naast de uitvoer krijgt de breedte van zijn langste regel**
  (`codeBreedte` in `PyRunner/breedte.ts`, half tot driekwart van het
  veld); past die niet, dan staat de uitvoer eronder, in een vak van vaste
  hoogte. Op een vaste zestig procent brak in 184 schermen een regel af.
  Past de langste regel ook zo niet, dan worden de letters van de editor
  kleiner, tot 80% (`codeSchaal`), zoals `pasCode` bij een codeblok.
- **Een teken heeft een vaste breedte** (9,1 pixels in de monospace van de
  huisstijl). Meten in de browser gaf het reservelettertype: het lettertype
  van de code laadt pas als er code in beeld komt, en dan brak een regel van
  95 tekens toch af.
- **Alles in het veld telt mee voor zijn hoogte**: de werkbalk, het
  uitklapblok met de klaargezette code en de ruimte eromheen
  (`rondDeEditor`), en de rand. Elk ontbrekend stukje was een scherm dat
  6 tot 75 pixels te lang was.
- **Een onderdeel dat niet kan krimpen, zoomt**: de spelboom van minimax
  meet de ruimte en zoomt tot 60% (`boomZoom`); `zoom` en geen `transform`.
  Het model is in beide weergaven even hoog, ook na Draai de tests.
- **Een opdracht in twee stappen** (`### De opdracht`, `### Aan de slag`):
  `opdrachten.test.ts` telde elke `###` als een eigen sectie, en keurde zo
  elke opdracht af waarvan het antwoord in de tweede stap staat. Een H2
  omvat nu zijn stappen.
- **"Het tabblad loopt vast" is "het tabblad van de browser"**: de les heeft
  zelf tabbladen.

In de lessen: elke lange opdracht van de route twee stappen, Run op de
compleet-pagina's een stap voor de code en een voor het model, pen en papier
bij dijkstra en knapsack van veertien naar acht en vijf tabbladen (met een
tabel per ronde die op een scherm past), en een FOUT/GOED met alleen de
regels die veranderen. `packages/shared/elk-scherm.test.ts` bewaakt de
verwijzingen per scherm, en hand-outs en cheatsheets houden `les_tabs:
false`.

**Wat een doorloop van algoritmes als leerling vond** (november 2026; alle
1124 schermen passen weer op 1280×720 en 1366×768, na eerst 144 en 111 die
dat niet deden). Elk scherm paste, en toch werkte de leerling er niet goed mee: een editor
van anderhalve regel, een grafiek in een vak van 100 pixels, de opdracht op
een ander scherm dan het veld. Sindsdien:

- **De editor laat minstens zes regels zien** (`MIN_REGELS` in
  `PyRunner/opmaak.ts`). Alleen het hele veld had een ondergrens, en daar
  gingen werkbalk, klaargezette code en uitvoer nog af: op 18 schermen
  waren hooguit drie regels te zien. Met acht regels pasten 117 schermen
  van de route niet meer, waar de stappen, het veld, de tip en het antwoord
  samen op één scherm staan. Een scherm dat met de ondergrens niet past, is
  in de les ingekort of gesplitst. Het meetscript meldt per scherm hoeveel
  regels een Python-editor laat zien; minder dan vijf is met `--streng` een
  fout. Passen is ook hier niet genoeg.
- **Naast of onder volgt de startcode, niet wat de leerling typt**: bij een
  regel van 70 tekens sprong het veld onder het typen van naast naar onder.
  Een regel die met letters op 80 procent naast de uitvoer past, staat er
  naast.
- **Een grafiek krijgt ruimte**: naast de code minstens 45 procent van de
  breedte, onder de code de helft van de ruimte, en in een tabblad staat
  hij vóór de tekst.
- **De verwachte uitvoer staat in het veld**, zoals bij de CodeExercise:
  `les-tabs.js` telt de PyRunner als veld met een doel (`VELDEN_MET_DOEL`).
  In de route stonden de stappen en de verwachte uitvoer op De opdracht en
  het veld op Aan de slag; nu staan ze bij het veld, en De opdracht is
  alleen de beschrijving.
- **Stap voor stap breekt een regel niet af** (`afbreken={false}` op de
  HighlightedEditor): de kantlijn telt per echte regel, en bij een
  afgebroken regel stond nummer 9 naast `}`. Na Sluiten blijft de uitvoer
  van de opname staan.
- **De klaargezette code opent met een knop in de werkbalk**
  (Klaargezette code, op de plek van het label Python), en open staat hij
  onder de editor. Het uitklapblok onder de editor kreeg in een tabblad de
  opmaak van een tip en kostte 77 pixels; geen scherm Aan de slag met
  klaargezette code paste daardoor. De werkbalk blijft ook in een codekolom
  van 466 pixels (de helft van het veld, met de schuifbalk van Windows) op
  één regel: op twee regels was het veld 37 pixels hoger.
- **Een lange verwachte uitvoer rekt het veld niet op**: wat er rond de
  editor staat, telt tot de onderkant van de inhoud (`rondOm` in
  `opmaak.ts`), niet van het codevak dat het raster oprekt tot de hoogte
  van de uitvoerkolom. Eerst hield een hoge kolom zichzelf in stand.
- **Een open tip of antwoord schuift in zijn eigen vak** (`openBlokInVak`,
  voor elke cursus met tabbladen).
- **De spelboom heeft Bekijk de boom groot**: een dialog met de boom op ware
  grootte.
- **Het model zegt geen undefined**: Pyodide maakt van `None` `undefined`,
  en `formatValue` zegt "geen". Knoppen en uitkomsten zijn Nederlands, de
  titels zijn koppen voor een schermlezer (`role="heading"`), en in een
  tabblad staan de knoppen ook in de DOM voor de testgevallen.
- **Onderzoek, Experimenteer, Bouw zelf en Uitdaging** hebben een werkvorm.

In de lessen: een doe-zin staat op het scherm met het veld, een stelling
deelt een tabblad met hooguit twee andere, de waarschuwing over een `while`
staat op het scherm waar de leerling hem schrijft (als regel **Pas op:** in
plaats van een blok van honderd pixels), en een regel van de startcode is
hooguit 66 tekens. Een scherm Aan de slag heeft een zin over de editor,
drie of vier stappen van één regel, het veld met de verwachte uitvoer, en
tip en antwoord; een kop als `## Opdracht: tel de beurten` heet `## Opdracht`
(voluit stond hij boven de rij stappen, 46 pixels), met de naam in de eerste
zin van De opdracht. Het spel van Hanoi staat in een tabblad naast zijn
knoppen.

**Wat Godot erbij bracht** (november 2026; alle 346 schermen passen op
1280×720 en 1366×768, na eerst 354 van de 370). De cursus heeft geen
oefenveld: de leerling werkt in de editor van Godot, en een les is uitleg,
een voorspelvraag, `## Stap N` met schermafbeeldingen of een paar regels
GDScript, het hele script tot dan toe, opdrachten en Er gaat iets mis.
Daarvoor is dit gekomen:

- **Een lange rij `## Stap N` toont na de eerste alleen het nummer**
  (`korteOpdrachten`: vier of meer stappen achter elkaar in een rij van
  negen tabbladen of meer), zoals de opdrachten dat al deden. Stappen en
  opdrachten zijn elk een eigen reeks. Alleen als de rij met de volle namen
  niet past (`rijPast`): een tabblad dat "2" heet is 42 pixels breed, en
  dezelfde vier stappen heetten in de ene les "Stap 2" en in de andere "2".
  De stappen zijn hier tabbladen, net als bij de Lego-auto. In Godot zelf
  heet een staptabblad sindsdien naar zijn inhoud en komt dit niet meer voor
  (zie Godot was te versplinterd); de regel geldt nog voor een cursus zonder
  `stapNaam`.
- **Je script tot nu toe en Je complete script hebben de werkvorm
  controleren.** Het script staat er direct, niet in een uitklapblok
  "Klik hier om te vergelijken": het tabblad is zelf al de klik.
- **Een open uitklapblok wordt gemeten als het klaar is met openklappen**
  (`transitionend` op de hoogte, in `LesTabs`). Docusaurus klapt een blok
  met een animatie open die langer duurt naarmate het blok hoger is: 503 ms
  bij een oplossing van zeventig regels. De les mat na een vaste 400 ms,
  halverwege, en het vak van `openBlokInVak` was dan 115 pixels te hoog. In
  een paneel duurt die animatie nu 1 ms (`transition-duration` in de opmaak;
  niet 0, want het thema rondt het openen af bij het einde van de
  transitie): het blok klapte anders eerst open tot ver onder de rand en
  sprong dan terug in zijn vak.
- **Een open tip of oplossing is minstens acht regels hoog**
  (`KLEINSTE_OPEN` in `speling.ts`, 190 pixels). Passen is ook hier niet
  genoeg: met de ondergrens van 90 pixels liet een open oplossing drie
  regels zien van een script van 35, en twee van een recept van vijf
  stappen, en dat telde als passend. Is er zo weinig ruimte, dan schuift de
  pagina voor de rest. Alleen naast een oefenveld voor de hele les (de
  oefenterminal van Linux) krimpt het vak nog tot 90: daar moet de tekst
  naast het veld blijven staan (`rooktest-linux`). Een procedure van meer
  dan een paar regels hoort geen uitklapblok te zijn maar stappen.
- **De docentenhandleiding zegt zelf wat een onderdeel is** (`doet`): een
  stap is een handeling in de editor, een opdracht staat in het eigen
  project, en controleren is je script naast dat van de les leggen.
- **De versie van Godot staat in de navbar**, niet meer als blok bovenaan
  elke les. Met dat blok onder de inleiding was het eerste scherm van bijna
  elke les een alinea en een banner; zonder opent de inleiding het tabblad
  erna, zoals in de andere cursussen.

In de lessen: de regel met de vorige en de volgende les onder elke les van
hoofdstuk 5 is weg (de knoppen doen dat), veertien tabbladen in de afsluiter
van het bewegingsscript zijn er acht (de sprong is één tabblad met vijf
stappen), Fouten zoeken heeft vier tabbladen uitleg met korte namen in
plaats van tien stappen op twee regels, een tabel direct onder code van zes
regels of meer staat niet ernaast in een smalle kolom (zet er een alinea
tussen, of geef hem een eigen stap als hij met zijn code niet op één scherm
past), en een video is een eigen stap of tabblad van hooguit 420 pixels
hoog. Een `## Stap N: Test het` van één regel staat onder de stap ervoor.
Godot-versies en Wat nu? houden `les_tabs: false`: naslag en een keuzelijst.

**Wat een review van Godot vond** (november 2026). Drie lezers: een op de
code, twee die de cursus als leerling doorliepen. Alle schermen pasten, en
toch: een oplossing in een vak van drie regels, een stap die code besprak
van het scherm ervoor, drie stappen die doortelden ("De tweede is …"), een
zin die bij het splitsen was weggevallen, en twee tabbladen die Voorspel
heetten. In de lessen is dat hersteld, met wat er inhoudelijk al fout stond
(een bestand dat de cursus nergens maakte, oorzaken onder Er gaat iets mis
die het symptoom niet gaven). `packages/shared/elk-scherm.test.ts` en
`src/docs-tests/schermen.test.ts` van godot bewaken nu: "hieronder" en "hierboven" per scherm, ook in een lijst; een
scherm dat met "Nu", "Daarom" of "De tweede" begint, ook als het met een
lijst opent; hooguit tien tabbladen per les, geteld als tabbladen en niet
als namen; geen twee tabbladen met dezelfde naam; elke "Stap N" in de tekst
bestaat in de les of in de les waar de regel naar linkt; geen stap De
basis; geen eigen regel met de volgende les, in welke vorm ook; en het
script tot nu toe als eerste dat op zijn tabblad te zien is. Een "tabblad"
is in deze lessen vaak een tabblad van Godot (TileSet, Uitvoer); zeg er dan
bij waar het staat ("onderin", "in de Project Manager"). De labelcontrole
van de Godot-runner leest elk vetgedrukt Engels woord als een knop van de
editor: zet de naam van een extern programma niet vet, of zet hem met een
reden in `GEEN_UI_LABEL` (`src/godot-tests/labels.ts`). Die controle en het
compileren van de blokken draaien alleen in CI, en CI draait pas bij een
PR: open die dus voordat je een omzetting klaar noemt.

**Godot was te versplinterd** (november 2026; 284 schermen in plaats van
346, alle op 1280×720 en 1366×768). De opdrachtgever: "Er mag niet gescrold
worden, maar dat betekent niet dat het scherm niet gevuld mag worden", en de
namen van de tabbladen moeten zeggen waar een leerling moet klikken. Elk
scherm paste, en toch klikte een leerling meer dan hij las: een scherm was
gemiddeld voor 47 procent gevuld, 199 van de 346 voor minder dan de helft, en
bijna elke les had de rij "Voorspel | Stap 1 | Stap 2 | Stap 3 | Stap 4".
Passen is niet genoeg, en leeg is ook niet goed. Sindsdien:

- **Een staptabblad heet naar zijn inhoud** (`lesTabs: { stapNaam: true }`,
  `stappenBijNaam` in `les-tabs.js`). `## Stap 2: Camera instellen` heet in
  de rij "Camera instellen"; de kop staat niet nog eens boven het scherm.
  Het nummer blijft in de bron: daaraan herkent de stap de werkvorm. Een
  keuze van de cursus; sinds december 2026 hebben Godot, play, robotica en
  fullstack hem.
- **Een tussenkop `####` begint geen nieuw scherm.** Twee of drie korte
  handelingen staan samen op één scherm, elk onder een `####`; alleen een
  `###` maakt een stap. In een paneel heeft een `####` weinig lucht.
- **Een inleiding met een leerdoel opent het tabblad erna, als dat past**
  (`lesTabs: { volScherm: true }`, `openingVan`). Als eigen tabblad Uitleg
  was dat in de zeven delen van het bewegingsscript een scherm van 73 tot
  152 pixels. Zonder de keuze blijft het een eigen tabblad: bij de Lego-auto
  was het scherm met de eerste stap erbij te lang.
- **Het meetscript noemt de schermen die samen op één scherm passen**
  (`versplinterd` in `meet-selectie.js`): twee stappen van hetzelfde tabblad,
  of twee tabbladen zonder stappen met dezelfde werkvorm (stap na stap,
  uitleg na uitleg). Een vraag, een opdracht, een fout en een controle
  blijven een eigen scherm. Het meet daarvoor de inhoud van elk scherm
  (`inhoud`: het paneel zonder de rij Vorige en Volgende en de rij stappen)
  en zegt hoe vol een scherm gemiddeld is. In de cursussen in
  `VOLLE_SCHERMEN` (nu Godot) is zo'n paar met `--streng` een fout; voor de
  andere staat het in het verslag.
- **In de lessen**: de stappen zijn per les samengevoegd tot twee à vier
  tabbladen met een naam van hooguit 22 tekens ("Collision verven", "Signal
  koppelen"), gemiddeld 5,8 tabbladen per les en hooguit acht. Een `:::tip`
  die één zin kan zijn, is één zin; een stap "Test het" van twee regels staat
  onder de handeling die hij test. Het blok van GDQuest staat onder het
  script in plaats van boven de les. De lestekst noemt geen stapnummer meer
  ("bij Camera instellen", niet "in Stap 3"). Code, plaatjes, links, vaste
  id's en opdrachten zijn niet veranderd.
- **Wat er nog leeg is, hoort bij de vorm**: een voorspelvraag (gemiddeld
  half vol), een opdracht met dichte tip en oplossing (40 procent) en Er
  gaat iets mis met dichte blokken (23 procent). De stappen en de uitleg
  zijn voor 73 procent gevuld.

`src/docs-tests/schermen.test.ts` van godot bewaakt: elk staptabblad is
`## Stap N: <naam>` met een naam van hooguit 22 tekens, genummerd vanaf 1;
geen "Stap N" in lopende tekst; hooguit acht tabbladen per les.

**Wat play erbij bracht** (november 2026; alle 293 schermen passen op
1280×720 en 1366×768, na eerst 242 van de 315). De cursus heeft een eigen
oefenveld, de speeltuin (`PygbagRunner`): code in een editor en een spel dat
in een los spelvenster draait, één per pagina (`SharedRunner`, een iframe met
`position: fixed` boven de pagina). Buiten een tabblad komt het spel op de
plek van de code. Daarvoor is dit gekomen, elk met een test:

- **In een tabblad staan code en spel naast elkaar** (vanaf 997px): de code
  blijft te lezen terwijl het spel draait, en het veld is voor en na de klik
  op Speel even hoog. De kolom met het spel bepaalt de hoogte; de code
  schuift in de hare. Op een smal scherm staat de code er of het spel, zoals
  eerst. De maten staan in `PygbagRunner/maat.js`.
- **De kolom van de code volgt de langste regel van de code van de les**
  (`codeKolom`: 55 tot 68 procent van het veld, daarna kleinere letters tot
  80 procent). In een vaste kolom brak in een op de drie voorbeelden een regel
  af. Wat met de kleinste letters niet past (meer dan 84 tekens), hoort korter
  in de les: vijftien regels zijn herschreven.
- **Een veld dat het enige op zijn scherm is, neemt de ruimte die over is**
  (`veldInScherm`, tussen een spel van 240 bij 180 en de hele kolom), en staat
  ruimte af als er op zijn scherm iets openklapt: de voorkennis, een tip, de
  oplossing. Eerst hield het zijn volle hoogte, en was met een blok open bijna
  de helft van de schermen te lang. Een veld in een open oplossing doet
  hetzelfde (`spelInBlok`). De twee rekenen niet op elkaars hoogte: het veld
  van de opdracht trekt eerst de kleinste maat van het andere af.
- **De tip en de oplossing staan in het veld** (`hulpInVeld` kent nu ook de
  `PygbagRunner`): knoppen Spel, Tip en Oplossing boven het spel. In play is
  de oplossing zelf een speeltuin, zonder codeblok ernaast; zijn code wordt
  het codeblok van de hulp (`oplossingInSpeeltuin`), en Speel de oplossing
  speelt hem af in het vak van het veld, zonder de code van de leerling aan te
  raken. De console zegt dan dat de oplossing draait. Een opdracht met een
  eigen veld en een oplossing met een tweede veld paste op geen van de twintig
  schermen. Achter de tip is het spel niet te zien, maar het draait door.
- **Een codeblok met dezelfde speeltuin eronder staat er één keer**
  (`zonderDubbeleCode` kent de `code`-prop van de speeltuin), ook in een
  oplossing. Dat is de vorm die play voorschrijft: het blok om te lezen, de
  speeltuin om te draaien. In een tabblad staat de code van de speeltuin
  altijd in beeld.
- **Het spel stopt als zijn tabblad, stap of uitklapblok dichtgaat**
  (`useInBeeld`). Het spelvenster zweeft los boven de pagina en bleef anders
  over het volgende scherm heen staan.
- **Het spelvenster volgt zijn vak elk beeld** (`requestAnimationFrame` in
  `SharedRunner`), niet alleen bij scrollen: een veld dat zich aanpast of een
  tip die opengaat, verschuift het vak zonder dat er gescrold wordt. Wat onder
  de navbar of buiten een schuivend vak valt, is afgeknipt (`knip`, met
  `clip-path`), en een vak dat niet te zien is (`visibility: hidden`),
  verbergt het venster.
- **De balk "Python Game" is in een tabblad weg**: hij kostte elk scherm 37
  pixels, en in een open oplossing schoof de knop Stop erdoor uit beeld. Stop
  staat naast de knop Speel.
- **De docentenhandleiding telt een genummerde opdracht en de fouten ook als
  ze een stap zijn** (`STAP_MET_VORM` in `plugins/werkvormen.js`): in play
  staat een opdracht als stap in het tabblad van zijn onderwerp.
- **Het meetscript** klikt met `--klik` op Speel in browser en op Speel de
  oplossing, en telt de regels code die een speeltuin laat zien.

In de lessen: een `###` naar zijn inhoud in plaats van De basis (32 keer),
een opdracht met deelvragen a, b en c als eigen tabblad met een stap per
deelvraag, de code waar een opdracht over gaat op het scherm van de opdracht
(een eigen speeltuin met die code) in plaats van "pas de code hierboven aan",
en losse fragmenten met uitleg in hoofdstuk 10 als `<CodeUitleg>`. De
cheatsheet, de veelgemaakte fouten en de pagina's voor de docent hebben
`les_tabs: false`. Elke opdracht waarvan de oplossing in de browser speelt,
heeft een eigen speeltuin vóór de tip (vanaf nul: alleen `import play`),
zodat de tip en de oplossing overal in het veld staan, zoals bij python
(`opdrachten.test.ts`); eerst was dat bij 13 van de 47 zo. Een opdracht
zonder speeltuin (pygame-ce, geluid en video, een controller, een antwoord
in woorden) houdt zijn uitklapblokken: met zo'n blok open passen 14 van de
144 metingen niet, en daar schuift de oplossing in haar vak, of de pagina.
Past een opdracht met zijn veld niet, dan staat de slotnotitie "Waar kom je
dit later weer tegen?" op het laatste scherm van de uitleg in plaats van
onder het veld.
`packages/shared/elk-scherm.test.ts` bewaakt de verwijzingen per scherm, en
`src/docs-tests/schermen.test.ts` van play dat een scherm dat de speeltuin noemt er een
heeft.
