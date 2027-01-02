# Les-tabbladen: hoe ze werken

Achtergrond bij de root-`CLAUDE.md`: waarom een regel er is, wat er gemeten is en wat
eerder misging. De regels zelf staan daar.

## Les-tabbladen

De opdrachtgever wil dat een leerling in een les niet meer hoeft te scrollen.
Elke `##`-sectie van een les is daarom een tabblad bovenaan de pagina, en de
inhoudsopgave rechts is weg. Dat is sinds november 2026 de standaard
(schrijfgids §2 en §15). De web-cursus, de python-cursus, robotica,
fullstack, linux, ctf, de editor-cursus, algoritmes, Godot, play en embedded zijn omgezet. De meesterproef heeft ze ook, al is het geen cursus: daar hoeft zo geen pagina te scrollen (`sites/informatica/meesterproef/CLAUDE.md`). Een site zet het aan met `lesTabs: true` in `createConfig`; een
pagina zet het uit met `les_tabs: false` in de front matter.

Een cursus omzetten is werk per cursus, niet één schakelaar:

1. `lesTabs: true`, en de onderdelen in `MDXComponents` van de site.
2. Het oefenveld van de cursus leren zich aan het scherm aan te passen
   (`useInLesTab`, zoals de web-`CodeEditor` en de `CodeExercise` van
   python-runner, met `components/LesTabs/pasHoogte.ts`).
3. Bouwen en meten met `node scripts/meet-les-tabs.mjs <site>`. Wat niet op
   1280×720 past: eerst splitsen (een `###` erbij), dan inkorten.
4. Elk scherm nalopen op verwijzingen naar iets dat er niet meer staat, en
   de cursus in de tabel van `packages/shared/elk-scherm.test.ts` zetten: die
   test faalt tot hij erin staat, en legt dan de gedeelde regels naast elke
   les. Wat alleen bij deze cursus hoort, komt in zijn eigen `schermen.test.ts`,
   met `leesCursus` uit `packages/shared/testhulp/cursus.ts`.
5. De docentenhandleiding herschrijven (zie `werkvormen.md`).

Tot een cursus is omgezet, houdt hij de inhoudsopgave rechts en zijn oude
docentenhandleiding. Zet `lesTabs` dus niet aan zonder de stappen erna.

De remark-stap `packages/shared/plugins/les-tabs.js` wikkelt bij het bouwen
elke `##`-sectie in een `<LesTab>` binnen één `<LesTabs>`, en in een sectie
met `###`-koppen elke `###` in een `<LesStap>` binnen `<LesStappen>`
(`packages/shared/components/LesTabs`; de site registreert ze in
`MDXComponents`, met `LesLeerdoel`, `LesVoorbeeld`, `LesVeld` en `LesDoel`). De bron van een les verandert niet. De titel en de startcode
blijven boven de tabbladen; uitleg vóór de eerste `##` wordt het eerste
tabblad, "Uitleg"; een kop met een dubbele punt krijgt als label het stuk
ervoor. Twee dingen krijgen geen eigen tabblad, want dat was een scherm met
één zin en een knop Volgende: het leerdoel van de les ("Wat ga je leren?",
hooguit twee alinea's) staat in een `<LesLeerdoel>` bovenaan het tabblad
erna, met de kop erin voor een link en een schermlezer; en uitleg vóór de
eerste `##` van één alinea opent het eerste tabblad. Heeft dat tabblad
stappen, dan staat het leerdoel boven de rij stappen en alleen bij de eerste
(een kind van `<LesStappen>` dat geen stap is): onder de rij las het als een
deel van stap 1.

**De uitleg waar een les mee begint, is één tabblad.** Een les over
JavaScript begint met drie of vier secties uitleg, elk naar zijn onderwerp
genoemd. Als losse tabbladen stond de rij in acht van de zestien lessen op
1280 pixels op twee regels. `voegUitlegSamen` maakt er één tabblad Uitleg
van, met elke sectie als stap (en de stappen van zo'n sectie op hetzelfde
niveau); zo heeft die les dezelfde vorm als een les over HTML met zijn
Theorie. Alleen de uitleg vooraan, en alleen als er daarna nog een ander
tabblad komt. De kop van een sectie gaat mee in zijn stap, dus een link
ernaartoe blijft werken. De stap staat achteraan in de docs, na de begrippen: Docusaurus heeft
dan de id's van de koppen gezet.

Een tabblad Theorie met vijf koppen was zelf nog tot 1330 pixels te lang.
Daarom de stappen: een rij genummerde knoppen in het tabblad, één stap
tegelijk in beeld. Wat in een sectie vóór de eerste `###` staat, is de eerste
stap, "De basis" (id `<sectie>-basis`); één losse alinea hoort bij de eerste
`###` en staat daar vóór de kop (boven de stappen stond hij bij elke stap
opnieuw). Staat er in die eerste stap alleen een blok als "Deze stap
gebruikt …", dan heet hij Vooraf; opent hij met de voorspelvraag, dan heet
hij Voorspel (`basisLabel`). Een sectie die zo maar één stap zou krijgen, heeft geen stappen.
Omdat er iets vóór de kop kan staan, verbergt de opmaak de kop van een
tabblad of stap met `> h2` en `> h3`, niet met `:first-child`. De knop Volgende onderaan een tabblad loopt eerst de stappen door en
gaat dan naar het volgende tabblad. Ook de uitleg vóór de eerste `##` krijgt
stappen van zijn `###`-koppen (`uitlegMetStappen`). Uitleg vóór de eerste
`##` van één info-blok met hooguit twee alinea's is geen tabblad: hij opent
het tabblad erna, net als één losse alinea (18 projectstappen hadden een
tabblad Uitleg met alleen "Deze stap gebruikt …").

**Er gaat iets mis staat na de opdrachten**, ook als de bron hem ervoor
heeft (`foutenNaOpdrachten`). In de lessen van de python-cursus stond hij
tussen de uitleg en de eerste opdracht, en bracht de knop Volgende een
leerling langs fouten die hij nog niet had kunnen maken. Alleen in die vorm:
staat er vóór de fouten al een tabblad waarin de leerling iets doet (de
stappen en Test het van de Lego-auto), dan gaan de fouten over dat werk en
blijven ze staan. En het tabblad komt direct na de rij opdrachten: een
afsluiter als Maak het je eigen of Verder bouwen blijft het laatste.

**Wat de stap naast elkaar zet, of weglaat.** Bij het omzetten van de
python-cursus paste van de 595 schermen 250 op 1280×720. Deze regels in
`les-tabs.js`, met een `###` boven elke voorspelvraag en elke fout, brachten
dat naar 590 van de 665; de rest was splitsen en inkorten (724 van de 724):

- Een codeblok met "Uitvoer:" en zijn uitvoerblok komt in een
  `<LesVoorbeeld>`: de code links, de uitvoer rechts. Is de code twaalf
  regels of langer en de uitvoer kort, dan staan de alinea's toelichting
  erna ook rechts. Een codeblok met `<Voorspel>` eronder staat ook naast
  elkaar. Bestanden met hun naam erboven (**`rekenen.py`**, **`main.py`**)
  staan naast elkaar, met een voorspelvraag als laatste kolom.
- Het doel van een opdracht staat in het oefenveld: "Verwachte uitvoer
  (bij …):" met zijn blok, of het doelplaatje van een turtle-opdracht, vlak
  voor het veld. De stap zet ze in een `<LesDoel>` binnen `<LesVeld>`, en de
  `CodeExercise` toont ze met `useLesDoel` in zijn uitvoerkolom, onder wat de
  leerling zelf krijgt (op een smal scherm boven de code). Een blok zonder
  die kop blijft staan: gegevens om te kopiëren zijn geen uitvoer. Schrijf
  de kop dus als eigen regel, niet aan het eind van een zin.
- Een codeblok met daaronder een oefenveld met dezelfde code vervalt (er
  mag één alinea tussen staan; het veld komt dan op de plek van het blok).
- In een paneel vervalt een scheidingslijn (`---`), is een plaatje hooguit
  een derde van het scherm hoog, is een info-blok lager, en schuift een
  codeblok van meer dan zestien regels in zijn eigen vak (vier voorbeelden
  in het hoofdstuk Klassen; niet in een uitklapblok). Zo'n vak heeft een
  schaduw aan de rand waar nog code buiten beeld staat.
- Stap voor stap staat in een tabblad op de plek van de editor en de
  uitvoer, op de hoogte van het veld (`Stapper` met `hoogte`): de code
  schuift in zijn vak met de regel die aan de beurt is in beeld, en een
  tekening heeft een eigen kolom. Onder het veld was het scherm tot 1634
  pixels te lang. Heeft een turtle-opdracht een doelplaatje, dan zijn de
  eigen tekening en het doel samen niet hoger dan het veld.

Wat een auteur zelf doet: de voorspelvraag van een les staat onder
`### Voorspel` (met het voorbeeld erboven was dat scherm tot zeshonderd
pixels te lang; zet de kop boven de zin die de code inleidt), elke fout
onder Er gaat iets mis heeft een eigen `###`, en een lange projectopdracht
heeft twee stappen, `### De opdracht` (de beschrijving) en `### Aan de slag`
(de zin over het programma van de vorige stap, het doelplaatje of de
verwachte uitvoer, het veld, tip en oplossing). Gegevens die de leerling
moet kopiëren, staan bij het veld, na "Plak je programma …", in een
uitklapblok: hij heeft één klembord, en stonden ze op het scherm ervoor,
dan was zijn programma weg op het moment dat hij het wilde plakken. "Kopieer
je programma voordat je verdergaat" staat aan het eind van de opdracht, op
het scherm met het veld, niet op het laatste tabblad. Onder een
voorspelvraag staat geen code die het antwoord laat zien: wat erna komt,
staat in zijn `<Uitleg>` of in een volgende stap. De python-cursus bewaakt
dit in `src/docs-tests/schermen.test.ts`.

Wat vastligt, en waarom:

- **Elk paneel blijft gemount en staat in de HTML van de build**; een paneel
  dat niet aan de beurt is, is `hidden`. Een oefenveld dat opnieuw mount raakt
  zijn werk kwijt (de opslag van de web-`CodeEditor` hangt aan de volgorde van
  alle velden op de pagina), en `cross-links` zoekt het doel van een link in
  de HTML. Geen `@theme/Tabs`: dat mount na het laden opnieuw.
- **Geen `transform`, `filter`, `contain`, `overflow`, `z-index` of animatie
  op de wortel en de panelen.** Elk daarvan maakt een eigen laag, en dan valt
  een oefenveld op Groter (`position: fixed`) onder de navbar.
- **Het onderdeel volgt zelf het adres** (`useLocation`): Docusaurus scrolt
  niet naar een kop in een verborgen paneel. Een link naar een kop opent het
  tabblad en de stap waarin hij staat en scrolt er dan naartoe; een klik op
  een tabblad of een stap zet de hash met `history.replaceState`, buiten de
  router om. Het doel van een adres is een kop óf een paneel: het tabblad
  Uitleg en de stap De basis hebben geen kop.
- **Boven de tabbladen staat zo weinig mogelijk.** Op een breed scherm
  (vanaf 997px, waar de lessenlijst links staat) vervalt het kruimelpad, en
  staat de titel klein vóór de rij tabbladen, in dezelfde balk die onder de
  navbar plakt (`titelBijTabs` in `les-tabs.js` zet de `#`-kop in
  `<LesTabs>`; de werkvormen en de schermen ziet hij niet). Past de titel er
  niet naast, dan staat hij op een regel erboven: de rij tabbladen gaat voor.
  Een titel uit de front matter zet Docusaurus zelf boven de pagina; die
  blijft daar, op 1,75rem. Op een telefoon staan titel en rij onder elkaar,
  zoals eerst. Een cursus met tabbladen heeft geen link Bewerk deze pagina
  (`createConfig` haalt `editUrl` weg, ook in een losse docs-plugin): hij
  stond onder elk scherm. In een paneel is
  de `##` zo groot als een tussenkop, is een uitklapblok lager, en staan een
  tip en een antwoord die dicht zijn naast elkaar.
- **Een oefenveld in een tabblad past zich aan het scherm aan.** Het veld
  vraagt met `useInLesTab()` of het in een tabblad staat. De web-`CodeEditor`
  zet code en voorbeeld daar vanaf 769px naast elkaar, ook in een veld dat
  `stacked` is, en neemt de hoogte die op het scherm overblijft na wat er in
  het paneel boven en onder staat (`pasHoogte.ts`: nooit hoger dan de
  `height`-prop, nooit lager dan 240 pixels). Staat er in het paneel een tip
  of antwoord open, dan meet het veld niet opnieuw: de editor kromp anders
  onder het typen. Buiten een tabblad en op een telefoon verandert er niets.
  De `CodeExercise` van python-runner doet hetzelfde vanaf 997px: code links,
  uitvoer rechts, met het vak voor de uitvoer er al voordat er iets gedraaid
  is (anders schoof de knop Volgende weg bij de eerste klik op Uitvoeren). Het
  meten zelf staat in `veldMaat.ts`, voor python, algoritmes en (de melding bij
  een fout) play. Tot januari 2027 had elk veld er een eigen kopie van, en mat
  dat van python niet opnieuw als alleen zijn breedte veranderde.
- **De les krijgt de breedte van de inhoudsopgave** met een regel in
  `@layer docusaurus.infima`. Docusaurus zet de kolom op 75% met `!important`
  in een latere layer, en bij `!important` wint de eerste layer; een losse
  regel verliest, hoe specifiek ook.
- Op papier staan alle panelen onder elkaar.

**Elk scherm staat op zichzelf.** Een tabblad of stap is alles wat de
leerling op dat moment ziet. Een zin als "de startcode in de editor
hieronder" klopte op de lange pagina en wijst nu naar een ander tabblad: in
14 van de 33 web-lessen vroeg Predict zo naar code die er niet stond. Wijs
dus alleen naar wat in hetzelfde scherm staat, en zet de code waar een vraag
over gaat erbij. Wat op een ander scherm staat, noem je bij zijn naam ("uit
de uitleg", "in de volgende stap"). `packages/shared/elk-scherm.test.ts`
bewaakt dat voor elke cursus, en leest een les met
`packages/shared/plugins/les-schermen.js`, dezelfde stap als de build; een
plaatje telt daar als iets dat te zien is, `opTab` is wat er op het tabblad
staat. Tot januari 2027 had elke cursus zijn eigen kopie van deze regels, en die
liepen uiteen: de ene las ook lijsten en de andere niet, en twee schermen van de
editor-cursus begonnen met "Hierna" en "Nu" zonder dat iets het zag.

Een kop die op zijn tabblad of stap al voluit staat, is verborgen voor het
oog en blijft voor een schermlezer en een link. Bij die verborgen kop hoort
`overflow: hidden`: `clip-path` verbergt de tekst, maar hij telt dan nog mee
voor de breedte van de pagina, en op een telefoon schoven 18 schermen
daardoor zijwaarts. Op een telefoon schuift de rij stappen, net als de rij
tabbladen; zes stappen onder elkaar waren 240 pixels knoppen.

`les-tabs.test.ts` en `components/LesTabs/LesTabs.test.tsx` bewaken dit.
Tabbladen garanderen niet dat een onderdeel op één scherm past:
`node scripts/meet-les-tabs.mjs <site>` (na een build, met Playwright) meet
per les, per tabblad en per stap op 1280×720 en 1366×768 hoeveel pixels het
te lang is, op hoeveel regels de rij tabbladen staat, en (ook op 390×800)
of een scherm zijwaarts schuift. Het opent vier lessen tegelijk; met
`--les=klassen/15f` meet het alleen de lessen met dat stuk in hun pad, en
met `--klik` klikt het in elk scherm met een Python-veld ook op Uitvoeren en
op Stap voor stap en meet het na elke klik opnieuw: een scherm dat past tot
je iets aanklikt, past niet (met `--streng` een fout). Wat
dan nog te lang is, is tekst: een stap of een Er gaat iets mis met meer
inhoud dan op een scherm past. Dat lost een auteur op, niet de opmaak.
**De tip en de oplossing van een opdracht staan in het oefenveld** (november
2026, issue 212). Een open oplossing onder het veld kreeg alleen de ruimte
die het veld overliet: bij opdracht 6a.3 van python twee regels. `hulpInVeld`
in `les-tabs.js` zet de uitklapblokken direct na een veld (de tip, dan de
oplossing; elk mag ontbreken) als `<LesHulp>` in het `<LesVeld>`, en het veld
toont ze met `useLesHulp` op de plek van zijn uitvoer: knoppen Uitvoer, Tip en
Oplossing boven dat vak (`components/LesTabs/Hulp.tsx`, voor elk veld
dezelfde; de knop heet Oplossing of Antwoord, zoals de les het noemt). De code
van de leerling blijft ernaast staan. Drie velden doen het: de `CodeExercise`
van python-runner, de `PyRunner` van algoritmes en de `CodeEditor` van web
(`VELDEN_MET_HULP`; daar heet de eerste knop Voorbeeld). De bron van een les
verandert niet: een auteur schrijft de tip en de oplossing als `<details>`
direct na het veld, zoals altijd. Wat per veld verschilt:

- **De CodeExercise voert de oplossing uit** (Voer de oplossing uit), los van
  de code en de uitvoer van de leerling. Het eerste codeblok van de oplossing
  gaat daarvoor als tekst mee, tenzij er `niet-draaien`, `niet-compileren` of
  `draaien-met` boven staat: een fragment gaf een NameError. Een tweede
  oefenveld in de oplossing met dezelfde code vervalt.
- **De PyRunner en de CodeEditor voeren het antwoord niet uit**: daar bouwt
  een antwoord vaak voort op de editor ("Dit vervangt …") of is het een
  fragment.
- **De hulp krijgt de breedte die zijn langste regel code nodig heeft**
  (`hulpBreedte` in `paneel.ts`; de build geeft het aantal tekens mee als
  `tekens`): minstens de helft van het veld bij de CodeExercise, 45 procent
  bij de PyRunner en de 40 procent van het voorbeeld bij web, en hoogstens
  70 procent. De code van de leerling levert in zolang de hulp open staat, en
  een regel die dan niet past, schuift (`afbreken={false}`: afgebroken telde
  de kantlijn hem als twee regels). In een vaste kolom paste de langste regel
  bij algoritmes en web naar schatting bij twee op de drie antwoorden niet
  (geteld in de bron), en was het eind dan afgesneden. Het antwoord onder de
  code zetten is geprobeerd en teruggedraaid: in een veld van driehonderd
  pixels bleef er dan één regel van het antwoord over.
- **Het vak wordt niet lager als je wisselt**: een korte tip liet het veld
  krimpen, en dan versprong alles eronder.
- **Tip en oplossing staan ook dicht in de HTML van de build**, in de
  fallback van het veld: `cross-links` zoekt een link erin.
- Een uitklapblok dat niet direct na een veld staat (een opdracht zonder
  veld, een oplossing met een ander oefenveld erin) blijft een uitklapblok.
- Het meetscript klikt met `--klik` ook op Tip en Oplossing en voert de
  oplossing uit (`naHulp`).

## Wat er in beeld is

De opdrachtgever vroeg of het lesmateriaal prominenter in beeld kan (december
2026). Gemeten op 1280×720, voor elke cursus met tabbladen gelijk: de lijst met
lessen links neemt 300 pixels (23% van de breedte) en de les 948; de navbar is
60 pixels hoog, de titel met de tabbladen en de rij stappen samen 115, en de
lestekst begint zo op 175 pixels van boven. De les krijgt ongeveer de helft
van het scherm. De footer kost niets: die schuift onder de rand als er geen
ruimte is.

- **De lijst met lessen is in te klappen** (`docs.sidebar.hideable` in
  `createConfig`, voor elke cursus; de knop staat onderaan de lijst). Ingeklapt
  blijft er een strook van 30 pixels en is de les 1203 pixels breed. Standaard
  staat hij open, en de keuze geldt tot de pagina herladen wordt (Docusaurus
  bewaart hem niet). `node scripts/meet-les-tabs.mjs <site> --lijst-dicht`
  meet met de lijst dicht: tekst breekt dan minder af, maar wat met de breedte
  meegroeit kan hoger worden. Bij de invoering pasten zo alle schermen van de
  tien cursussen met tabbladen. CI meet met de lijst open; na een wijziging
  aan een oefenveld of aan de opmaak van LesTabs is `--lijst-dicht` de moeite.
  Of twee schermen samen passen, geldt voor de lijst open: met de lijst dicht
  noemt het script in Godot vier paren, omdat een breder scherm korter is.
- **Een korte inleiding zonder kop is geen eigen scherm** (`lesTabs: {
  volScherm: true }`, nu ook fullstack). Een inleiding van hooguit twee
  alinea's, of alleen `<Voorkennis>`, opent het scherm erna als dat er ruimte
  voor heeft (`inleiding` in `openingVan`, met de schatting `hoogteScherm`).
  In fullstack was dat in zeventien lessen een scherm De basis of Vooraf met
  twee alinea's en een knop Volgende, en in één les een scherm met alleen het
  dichte blok. Zonder de keuze verandert er niets: de andere cursussen zijn
  gemeten met hun eigen opening.
- **Wat het meetscript versplinterd noemt, zijn alleen schermen die samen
  horen** (`versplinterd` in `meet-selectie.js`). Stappen van een tabblad met
  opdrachten (`onderzoeken`, `aanpassen`, `maken`) en een stap die een vraag
  is (Controlevraag, Voorspel, Test jezelf) houden hun eigen scherm, net als
  een opdracht en een vraag die een tabblad zijn. Van de 252 paren die het
  verslag van fullstack noemde, waren er 131 twee opdrachten na elkaar.
- **Schermen van de uitleg die samen passen, staan samen**, met een
  tussenkop `####` voor het tweede deel (een `####` begint geen nieuw scherm
  en houdt zijn adres). Fullstack 1378 werd 1320 (zie
  `sites/informatica/fullstack/CLAUDE.md`), algoritmes 1140 werd 1112 en
  robotica 389 werd 381. Twee stappen van een tabblad, of twee tabbladen
  zonder stappen; niet samen gaan een vraag, een opdracht, een fout, een eerste
  stap zonder kop (De basis, Vooraf), een tabblad Run, `## Zo bouw je het op`
  van algoritmes (een test eist de kop), een rij snippets of stellingen, en
  een tabblad `## Stap N` waar de lestekst naar verwijst (de Lego-auto, de
  RoboCup). Een les die zo nog maar één tabblad overhoudt, verliest zijn
  tabbladen en wordt als één scherm gemeten: in RoboCup was dat 3 pixels te
  lang, en die is teruggezet. In robotica zijn de pagina's die hun stappen uit
  een deel (`_delen/`) halen niet aangeraakt.

Niet gebouwd: een lesmodus die ook de navbar verbergt (de les krijgt dan zo'n
80% van het scherm; een nieuw onderdeel, en twee standen om te meten), en de
kop compacter (25 tot 30 pixels).

## Namen van tabbladen en stappen

De naam van een tabblad of stap zegt waar de leerling moet klikken
(schrijfgids §2). Een telling over alle cursussen met tabbladen (december
2026, op een vraag van de opdrachtgever) vond 25 tabbladen die "Stap 1" of
"Deel 2" heetten, 90 stappen die De basis heetten, en zo'n 650 opdrachten die
in de rij alleen "Opdracht 2" waren. Sindsdien, elk met een test:

- **Een staptabblad heet naar zijn naam** in robotica en fullstack ook
  (`stapNaam`, zoals Godot en play): `## Stap 2: Eerst stoppen` heet "Eerst
  stoppen", en de tekst noemt die naam in plaats van "stap 2". In de
  Lego-auto paste de rij met de oude namen niet op één regel; vijf delen
  hebben kortere namen gekregen, met het oude adres als vast id. Twee
  tabbladen van algoritmes zonder naam ("Deel 1", "Stap 0") hebben er een
  gekregen.
- **Geen stap heet De basis.** Wat vóór de eerste `###` van een sectie
  staat, heeft een `###` naar zijn inhoud gekregen ("Padding en margin",
  "Waarom Docker"). Ook de uitleg vóór de eerste `##`: begint die met een
  `###`, dan heet zijn stap naar die kop (`alsStappen` in `les-tabs.js`; met
  één `###` heeft hij geen eigen stappen, en heette hij De basis).
- **Een opdracht staat in de rij met haar naam**: `## Opdracht 2: Lange
  namen` is op het tabblad "2 Lange namen" (`toon`, `opdrachtNamen`), het
  label blijft "Opdracht 2" voor de knop Volgende. Alleen als de rij dan ruim
  op één regel past, en de titel van de les er nog naast staat als hij daar
  stond; anders blijft het "Opdracht 2" (117 tabbladen in 60 lessen, met
  lange namen of veel opdrachten). De breedte rekent per letter
  (`plugins/tekstbreedte.js`, in Chromium gemeten op de lettertypen van de
  huisstijl) tegen 933 pixels: met 7 pixels per letter en 948 stond de rij
  in vier lessen op twee regels, en in 5c van python de titel op een eigen
  regel. Een opdracht die een stap is
  (de rij Opdrachten van fullstack), heet in de rij naar haar naam: "Run -
  Opruimen" (`opdrachtStappen`); de knop nummert al, en de hele kop staat
  boven het scherm. Maar alleen als het nummer op de knop dat van de opdracht
  is: met een stap Vooraf ervoor staat Opdracht 3 op knop 4, en de tekst
  zegt "opdracht 3"; dan blijft het "Opdracht 3" (19 lessen van fullstack).
  Een schermlezer hoort op een tabblad met een naam de hele kop
  (`aria-label`): het icoon dat zegt dat het een opdracht is, ziet hij niet.
  Een naam die met code begint, krijgt geen hoofdletter (`hoofdletter`).
  Tussen 997 en 1279 pixels breed, waar de les smaller is, staat een rij met
  namen vaker op twee regels dan met "Opdracht 2"; de maat blijft 1280.

`packages/shared/tab-namen.test.ts` leest elke les van elke cursus met
tabbladen zoals de build (met de keuzes uit haar config) en eist: geen
tabblad "Stap N" of "Deel N", geen stap De basis, en in een cursus met
`stapNaam` geen "stap 2" in de tekst van een les met staptabbladen.
