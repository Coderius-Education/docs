# Een voorbeeld in stappen, met gemarkeerde regels

Achtergrond bij de root-`CLAUDE.md`: waarom een regel er is, wat er gemeten is en wat
eerder misging. De regels zelf staan daar.

## Een voorbeeld in stappen

Een uitleg die het programma in één keer toont, laat het resultaat zien en
niet hoe je erop komt (vakdidactiek, Eerst een uitgewerkt voorbeeld). Na een
proef in het hoofdstuk Herhalen van python (november 2026) geldt de vorm
hieronder waar een programma in de les groeit. Per cursus is het anders, want
de lessen zijn anders gebouwd:

- **python** (Beslissen, Herhalen, Functies 8 tot 9b, Data): de hele vorm.
  Het voorbeeld groeit in twee tot vier stappen (`###`, de kop in gebiedende
  wijs en los van het verhaal: "Schrijf de loop", "Herken de ronde"), elke
  stap toont de code tot dan toe met zijn uitvoer en wat er nog niet klopt,
  de voorspelvraag komt erna en gaat over een geval dat het voorbeeld niet
  voorzegt, en `## Maak het af` is een nieuw programma waarin één of twee
  stappen open zijn. De regels en wat een review eraan veranderde, staan in
  `sites/informatica/python/CLAUDE.md`.
- **algoritmes**: de bouw-route was al een voorbeeld in stappen, een pagina
  per bouwsteen. Het blok van een bouwsteen markeert wat er nieuw is, en de
  compleet-pagina begint met het tabblad Maak het af: het algoritme op één
  bouwsteen na, op een ander geval, vóór Alles samen (zeven routes). Minimax
  en cfg hebben er geen, en hanoi, knapsack en pagerank ook niet: daar is
  elke bouwpagina al een Bouw en test van precies de stap die open zou staan,
  en schreef de leerling dezelfde regels drie keer (de redenen in
  `stappen.test.ts`). Achteraan, na de Code-oefening waarin de leerling de
  hele functie al schreef, nam de hulp af en daarna weer toe. Als eigen
  tabblad heeft Maak het af het icoon van een opdracht (`vormNaarStartcode`);
  als stap van de uitleg, zoals in python, niet.
- **web** (js-basics, elf van de zestien lessen): de uitleg in stappen met
  de markering, zonder Maak het af: Opdracht 1 is daar al code die de leerling
  aanpast. Het voorbeeld heeft een eigen onderwerp, want Predict gaat over de
  startcode en mag niet voorgezegd zijn.
- **fullstack en Godot**: alleen de markering, in het hele bestand na de les
  (het tabblad `main.py`, Je script tot nu toe). Daar bouwt de leerling zelf
  mee in zijn eigen editor; een stap met een oefenveld is er niet.
- **play: niet.** Elk voorbeeld is daar een eigen programma per onderwerp:
  vier codeblokken in drie lessen bouwen voort op het blok ervoor. In een
  tabblad staat die code bovendien in de speeltuin (het codeblok vervalt),
  dus een markering vroeg een wijziging van de editor voor bijna niets. En de
  eerste opdracht van een les begint er vaak al met code die de leerling
  aanpast.
- **robotica, linux, de editor-cursus en ctf: niet.** Daar schrijft de
  leerling in de les geen programma dat groeit.

Dwing de vorm niet af waar er niets groeit: 9c (scope) van python toont
hetzelfde programma in drie versies, en in knapsack is elke bouwsteen een
nieuwe functie. Een gezocht voorbeeld is slechter dan het oude.

**Wat nieuw of veranderd is, is gemarkeerd, en de tekst zegt het ook.** De
fence heeft een metastring (```` ```python {2-3} ````), en de alinea erboven
noemt de markering ("De gemarkeerde regels zijn nieuw: …"): een markering is
een kleur, en op papier en voor een schermlezer is hij er niet (zie Kleuren
van code voor de tint en de balk). **De markering is uit te rekenen**:
`nieuwSinds(vorige, nu)` in `packages/shared/nieuw-sinds.js` geeft de regels
die er sinds het blok ervoor bij kwamen of veranderden (een langste
gemeenschappelijke reeks, en bij een gelijke stand die met de minste losse
stukken: een endpoint dat onderaan bij komt en eindigt zoals het endpoint
erboven, is één stuk; een lege regel is nooit nieuw), `uitMeta` leest een
metastring en `alsMeta` schrijft hem. Een metastring heeft geen spaties
(`{2,4-5}`): `uitMeta('{2, 4}')` is leeg. `bouwtVoortOp(vorige, nu)` zegt of
een blok een markering hoort te hebben: de helft van de regels van het blok
ervoor staat er weer in, ook als ze nu inspringen, en er kwam iets bij
(eerst telde een regel die in een loop of functie kwam niet mee, en hoefde
zo'n blok niets te markeren). In het hele bestand na de les zegt
`zinOverStand(nieuw, weg)` de zin erboven, met hoeveel regels er weg zijn
(`wegSinds`): een les die vier regels weghaalt, liet dat eerst nergens zien.
Elke cursus heeft een test die de markering daarmee vergelijkt
(`uitgewerkt.test.ts` van python, `stappen.test.ts` van algoritmes en van
web, `stand-markering.test.ts` van fullstack, `script-markering.test.ts` van
Godot); die van fullstack en Godot schrijven
hem ook, met `SCHRIJF_MARKERING=1`. Een markering met de hand klopt niet meer
zodra het blok ervoor verandert.

**Wie een codeblok leest, leest de fence met wat erachter staat**
(```` ```python[^\n]*\n ````). Zeven tests en een script van fullstack, drie
tests van algoritmes en twee van web lazen de fence met direct een regeleinde,
en vonden een gemarkeerd blok niet meer, of lazen de tekst tussen twee blokken
als code. De blokrunners en `packages/shared/codeblokken.js` lazen de
metastring al mee. Een doorloop als leerling vond er nog vijftien in tests
die toevallig groen bleven (`projecten`, `lesopbouw`, `turtle-plaatjes` van
python, vijf van algoritmes, drie van fullstack).

**Wat een doorloop als leerling van de uitrol vond** (november 2026; vijf
lezers, elk een cursus). Geen enkele bevinding blokkeerde, maar wat de vorm
beloofde, haalde hij niet overal:

- **Een Maak het af die je zonder het begrip haalt, oefent niets.** In 5a van
  python gaf `<`, `==` of `>=` op de open plek dezelfde uitvoer als `<=`; nu
  weegt hij drie koffers, en alleen `<=` geeft de verwachte uitvoer
  (`uitgewerkt.test.ts` vervangt het teken op elke open plek tegelijk). In
  algoritmes haalde `max(lijst)` de uitvoer van vind-maximum, en twee lussen
  die van max-en-min: zo'n variant geeft een andere uitvoer, of de opdracht
  sluit hem met een zin uit (`FLAUW` in `stappen.test.ts`). Bij de
  sorteeralgoritmes print het programma de lijst na elke ronde, en dan doet
  een `sort` het niet.
- **Een voorbeeld zegt Predict niet voor.** In vier lessen van web gaf de
  uitleg het antwoord op de vraag over de startcode; die vragen gaan nu over
  iets wat het voorbeeld niet laat zien (de tweede klik, de console vóór een
  klik).
- **Een les gebruikt niets wat pas later komt**: `[]` in 10a (pas in een
  oplossing van 10b), `or` en `not` in 5c (genoemd, nergens werkend),
  `:.1f` in 11c en `lijst[i] = …` vóór les 12. Python heeft daarvoor
  `UITGELEGD` in `lesopbouw.test.ts`, web `js-tekst-plakken` in de leerlijn
  (`'Aantal: ' + teller` in een opdracht van events).
- **De eerste opdracht na Maak het af vraagt iets anders**: in 5a, 5b, 8,
  9a, 9b, 10a, 10b en 11b vroeg hij eerst hetzelfde nog een keer.
- **Een fout in de les heet zoals het oefenveld hem toont.** Een fout bij het
  laden van een script heette in web `JavaScript fout: Cannot read …`,
  zonder de soort, terwijl de les "Uncaught TypeError" citeert
  (`FOUT_MELDING` in `components/FoutMelding/document.ts`).
