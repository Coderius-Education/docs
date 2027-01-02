# De controles op GitHub

Achtergrond bij de root-`CLAUDE.md`: waarom een regel er is, wat er gemeten is en wat
eerder misging. De regels zelf staan daar.

## Incrementele CI

CI doet alleen wat een wijziging raakt. De job `plan` draait
`scripts/wijzigingen.mjs` (logica en tests in
`packages/shared/wijzigingen.js`) en schrijft `changed.json`: per bestand de
gewijzigde regels, de geraakte sites (pnpm `--filter "...[<base>]"`, dus ook
sites die van een gewijzigd package afhangen) en welke jobs draaien. De
build-matrix bevat alleen geraakte sites, en bouwt tegelijk met de tests:
een build uploadt `<site>-gebouwd`, en pas de job `publiceer` maakt daar na
groene tests `<site>-static` van, het artifact dat de hostingbackend ophaalt
(`packages/shared/ci-poort.test.ts`). Het register zelf haalt de backend ook
uit CI: de job `registry` uploadt bij elke run de uitvoer van
`scripts/sites-json.mjs` als artifact `registry` (`sites.json`), en de backend
neemt dat van main over. Zonder die job kent hij geen enkele host en geeft
elke preview "onbekende host". Node, pnpm (via corepack) en de
pnpm-store zet elke job op met `.github/actions/node-pnpm`; een site-build
installeert alleen zijn eigen site. `cross-links` haalt de rest uit de
cache (`scripts/site-hash.mjs`, job `voorraad`). Docusaurus bouwt met Rspack
(Docusaurus Faster, `FASTER` in `packages/shared/config`): koud drie tot
zeven keer zo snel als webpack, en elke build byte voor byte gelijk. Er is
dus geen bundler-cache tussen runs (`ci-setup.test.ts`). Twee onderdelen
staan uit, en een site kan ze niet aanzetten (`createConfig` zet `faster` na
`...future`): de HTML-minifier van swc laat aanhalingstekens weg, behalve bij
een waarde met `&` of een spatie, en dan leest `controleer-cross-links.mjs`
nog maar een deel van de links (752 van de 7343 in robotica). Daarom meldt het
script elke pagina met een `href` of `src` zonder aanhalingstekens in een echte
tag als fout, en faalt het als het nergens een link vindt. En de persistente
cache van Rspack geeft andere chunk-namen dan een koude build. De blokrunners krijgen
`--alleen changed.json` en doen alleen de blokken op gewijzigde regels plus
wat erop doorbouwt (`draaien-met`); de tekstcontrole krijgt `--regels`. Een
globaal bestand (lockfile, root-config, `build.yml` en de acties die hij
aanroept, de registry) of de
nachtelijke run draait alles. De verplichte check `build` (job `build-klaar`) wacht
op elke job die het plan aanzet, ook de blokrunners; alleen `tekst` telt
bewust niet mee: een spel- of stijlfout mag een merge niet tegenhouden
(`ci-poort.test.ts`). Een nieuwe runner of een nieuw bestand dat een
job leest: zet het in `RUNNERS`, `PER_JOB` of `GLOBAAL` in
`wijzigingen.js`, anders slaat CI hem stil over. De blokrunners draaien
tegelijk in één job, `blokken` (elk met een eigen venv); alleen wat in
`EIGEN_JOB` staat (fullstack, die alle cores gebruikt) heeft een eigen job. Vijf losse jobs maakten de
eerste golf van een brede run groter dan de twintig runners die GitHub
tegelijk geeft, en dan wachtte `test` een halve minuut. Een nieuwe runner
krijgt een vlag, een functie en een plek in de lus van `blokken`;
`ci-poort.test.ts` eist dat. De job `browser` opent de gebouwde python-site in
Chromium en doet daar wat een leerling in de speeltuin doet
(`scripts/rooktest-speeltuin.mjs`); hij draait als de python-site gebouwd wordt,
dus ook na een wijziging in `packages/python-runner`. De job `terminal` doet
hetzelfde voor de oefenterminal van linux (`scripts/rooktest-linux.mjs`: Tab
vult aan, ook na Esc en wegklikken; Esc en dan Tab gaat naar de knop
Volgende; het antwoord uit de les vinkt elk doel af; met een open antwoord
blijven de terminal en zijn doelen in beeld, en schuift het antwoord in zijn
eigen vak; naast de terminal staat geen lege schuifbalk, en het wiel schuift
terug in wat er stond).

**Een wijziging in één cursus wacht niet op wat ze niet nodig heeft**
(december 2026). Zo'n run duurde twee minuten of meer, waarvan het meten
zelf twintig seconden; een brede run ruim vier. Drie dingen, elk met een
test:

- **Niet de hele map `.github/` is globaal.** Een regel in `dependabot.yml`
  bouwde en mat elke cursus (288 s). Globaal zijn `build.yml` en
  `.github/actions/`; `wijzigingen.test.ts` eist dat alles wat `build.yml`
  met `uses: ./…` aanroept daaronder valt. Een ander bestand in `.github/`
  draait de tests die het bij naam lezen.
- **De job `test` wacht niet op `plan`.** Hij rekent het plan zelf uit, met
  dezelfde stap (`plan --ci`, de keuze per gebeurtenis in `ciKeuze`), en
  begint zo bij de start van de run. `ci-poort.test.ts` eist dat de twee
  stappen dezelfde omgeving en dezelfde geschiedenis hebben: twee plannen
  die verschillen, testen iets anders dan er gebouwd wordt. De job draait
  dus altijd; raakt de wijziging geen test, dan slaat hij zijn stappen over.
- **`schermen-direct` meet zonder op `build` te wachten, als de builds en de
  delen samen op de runners passen.** `schermen` wacht op de hele
  build-matrix en haalt het artifact op; passen de builds en de delen van
  cursussen die deze run bouwt naast de lange jobs op de twintig runners
  (`MAX_DIRECT`, zestien), dan kiest het plan `schermen-direct`
  (`schermenDirect` in `wijzigingen.js`): die start meteen na `plan` en bouwt
  de cursus zelf, zonder comprimeren (hij meet alleen). Het plan zet nooit
  allebei aan (`meten` en `direct`). Eerst lag de grens op drie delen; een
  run met vijf cursussen duurde toen even lang als een volle. Een volle run
  meet na de builds: direct stonden er na het plan 41 jobs klaar voor twintig
  runners, en wachtte het laatste deel twee minuten.

Gemeten met handmatige runs op de branch, van de start van de run tot de
check `build`: één regel in een les van web 87 s (was 126 tot 148), één regel
in `dependabot.yml` 85 s (was 288), één regel in de opmaak van linux, waarbij
de hele cursus gemeten wordt, 122 s (was rond de 135), en één regel in de
opmaak van vijf cursussen, tien delen, 191 s (was 218 tot 233). Wat een
smalle run nu nog kost, is de job `test` (een minuut, waarvan een kwart
installeren) en vijf seconden per overgang naar een volgende job. In een run
met een paar cursussen kregen de korte jobs van `voorraad` vaak eerst een
runner, en wachtte een deel daar twintig seconden op; de plek van de job in
`build.yml` verandert dat niet (geprobeerd). Het plan begrenst ze sindsdien
(zie De job `cross-links` hieronder). De grens telt `voorraad` niet mee: dan
mat ook één les niet meer direct. Twee gevallen aan de rand, van vóór die
begrenzing,
nagemeten: python en algoritmes samen, tien delen naast veertien jobs van
`voorraad`, 195 s (in die run begon elke job twintig seconden laat; de
gewone route was er naar schatting even lang of twintig seconden langer
over), en vijf cursussen met een koude cache, waarbij `voorraad` elf
cursussen bouwt, 223 s, gelijk aan de gewone route. Direct meten kost wel
runners: elk deel bouwt zijn cursus zelf, bij algoritmes in zes delen zes
keer, een halve minuut per deel.

**Een volle run blijft ruim vier minuten** (250 tot 270 s). Het werk is
samen 3400 tot 3800 seconden op twintig runners, en de twintig delen van
`schermen` zijn daar 2100 tot 2350 van. Bij hun start lopen test, checks,
blokken en fullstack nog, en willen browser, terminal, cross-links en de
zestien jobs van `publiceer` ook een runner: zeven tot tien delen wachten,
samen 250 tot 410 s. `publiceer` begrenzen op vier tegelijk (`max-parallel`)
is geprobeerd en weer weggehaald: in twee runs wachtten de delen samen 275
en 247 s en startte het laatste na 131 en 150 s, tegen 273 tot 408 s en 127
tot 154 s zonder grens. Dat is geen verschil, en bij een run met veel builds
en weinig meten wacht de check `build` dan op de laatste golf. Wat een volle
run echt korter maakt, is meer runners of minder meten (1366×768 alleen
's nachts); minder delen maakt elk deel langer en wint niets.

**Een build die al groen gemeten is, wordt niet opnieuw gemeten** (december
2026). Een wijziging in de workflow, de planner of een test bouwt elke cursus
byte voor byte gelijk aan de vorige keer, en mat daarna elk scherm opnieuw.
Een deel van `schermen` (en van `schermen-direct`) rekent daarom eerst een
vingerafdruk uit (`scripts/build-hash.mjs`, logica en tests in
`packages/shared/build-hash.js`): de gebouwde site zoals de browser hem
laadt, en de meter (het meetscript, `meet-selectie.js`, de uitzonderingen, de
versie van Playwright en dus van Chromium, en de regel waarmee de workflow
het script aanroept). Was een deel groen, dan bewaart het een merkje onder
die vingerafdruk in de cache van GitHub; staat het merkje er al, dan slaat de
job Chromium en het meten over. Wat vastligt, elk met een test:

- **Alleen als de hele cursus gemeten wordt** (`heel`, dezelfde `heleSite`
  als het plan en het meetscript). Bij een paar gewijzigde lessen is er
  weinig te winnen, zegt een groene meting niets over de rest, en
  controleert het meetscript ook of de les in de build staat.
- **Het merkje komt alleen na een groene meting**: de twee stappen die het
  maken, zijn de laatste van de job en hebben geen `always()`.
- **De nachtelijke run en een handmatige volle run meten altijd**
  (`ALTIJD_METEN`), ook met een merkje. Zo valt op wat buiten de vingerafdruk
  veranderde (een lettertype op de runner), en is er een run om de meting
  zelf te klokken.
- **De commit van de build telt niet mee.** Twee manifesten voor
  docs-management dragen hem (`MET_COMMIT`; `buildCommit` in de plugins), en
  zonder die uitzondering was geen build ooit gelijk aan een vorige. De rest
  van die bestanden telt wel. Een nieuwe plugin met `buildCommit` maakt
  `build-hash.test.ts` rood.
- **Wat comprimeren erbij zet, telt niet mee** (`.gz`, `.br`):
  `schermen-direct` comprimeert niet, en meet dezelfde site.
- **Een service worker bewaart die manifesten niet vooraf.** De PWA van play
  zette van elk bestand een revisie in `sw.js`, ook van de twee manifesten:
  `sw.js` was bij elke commit anders, de build van play dus ook, en elke
  deploy gaf een leerling een nieuwe service worker. Ze staan nu in
  `globIgnores` (`pwa.test.ts`, en `build-hash.test.ts` voor elke site met
  een PWA).
- **Twee plugins die tegelijk globale data melden, leggen hun plek vast.**
  Docusaurus zet wat een plugin in `allContentLoaded` meldt in
  `globalData.json` in de volgorde waarin de plugins toevallig klaar zijn.
  Linux heeft er twee (begrippen en werkvormen): de volgorde wisselde per
  build, en daarmee `main.js` en elke pagina. Beide melden nu in
  `contentLoaded` een lege plek, en die volgorde is die van de plugins
  (`globale-data.test.ts`). Een nieuwe plugin met `setGlobalData` in
  `allContentLoaded` doet hetzelfde.
- **Een wijziging aan de meter meet alles** (`PER_JOB.schermen` in
  `wijzigingen.js` noemt ook `build-hash.js`), en geeft een nieuwe
  vingerafdruk: dan bestaat er nog geen merkje.

Een merkje van een PR is alleen in die PR te zien; een merkje van main (elke
push, en elke nacht) in elke PR. Het merkje hoort bij een deel (`2van6`): een
run die een cursus anders verdeelt dan de run die hem mat, meet hem opnieuw.
Gemeten op de PR, volle runs waarin aan de cursussen niets veranderde: 141,
170 en 176 s tot de check `build`, tegen 250 tot 300 s. Een deel dat zijn
merkje vindt, is na 12 tot 35 s klaar, en de twintig delen kosten samen 410
tot 460 seconden op de runners in plaats van 2100 tot 2350. Wat zo'n run dan
nog bepaalt, zijn test, checks, blokken en de rooktests. Lokaal, tien
cursussen twee keer gebouwd met een andere commit: tien keer dezelfde
vingerafdruk. Vindt een run geen merkje waar je er een verwachtte,
kijk dan in het log van de stap De vingerafdruk: het script zet daar per
groep bestanden (een bestand in de root, een map op het tweede niveau) een
korte vingerafdruk neer. Twee runs naast elkaar laten zien welke map
verschilt. Zo vielen `sw.js` van play en `main.js` van linux op: in de
eerste runs maten juist die twee cursussen elke keer opnieuw.

Een smalle run naspelen op een branch die ook de workflow wijzigt (vergeleken
met main draait dan alles): start de workflow met de hand, zet `volledig` uit
en geef bij `base` de commit waarmee vergeleken wordt.

**De job `cross-links` kan niet alleen de gewijzigde cursussen bekijken, en
het controleren is ook niet wat tijd kost** (december 2026, op een vraag van
de opdrachtgever). Verandert een kop in web, dan breekt een link in python
die ernaar wijst, in een cursus die de PR niet aanraakt. De job heeft dus van
elke andere cursus nodig welke pagina's en ankers er zijn, en welke links
naar de gewijzigde cursus wijzen. De controle zelf is goedkoop: lokaal, met
elf cursussen gebouwd, 78.559 links in 2,8 s (waarvan 15.434 naar een andere
cursus, bijna allemaal de navbar en de footer op elke pagina); in CI is de
stap 4 s. Wat kost, is het ophalen: voor elke ongewijzigde cursus een job
`voorraad` van tien tot twintig seconden, die een hele build uit de cache
haalt (robotica 190 MB) en weer uploadt. Een smalle run wacht daar niet op:
`cross-links` is tegelijk klaar met `publiceer`, dat op de tests wacht. Twee
dingen zijn overwogen en niet gebouwd: een klein register per cursus
(pagina's, ankers, links naar buiten) in plaats van hele builds, een dag of
twee werk voor dezelfde winst als hieronder; en `cross-links` overslaan als
een wijziging geen kop, link of bestand raakt, een giswerkregel op een
verplichte check.

**`voorraad` draait niet meer tegelijk dan er op de runners past**
(`voorraadTegelijk` in `wijzigingen.js`, uitvoer `tegelijk` van het plan,
`max-parallel` in de job). De veertien jobs startten tegelijk met de builds
en de delen van `schermen-direct`, en wie dan een runner kreeg was toeval. In
twee runs met python en algoritmes (tien delen) zonder de regel: 212 s, met
zes delen en een build die 17 tot 26 s wachtten, en 174 s, waarin de jobs van
`voorraad` wachtten. De regel: wat er over is naast de lange jobs, de builds
en de delen die direct meten, en nooit minder dan de helft. Bij één les zijn
dat er veertien van de vijftien (gemeten: de vijftiende begon 16 s later, en
`cross-links` wachtte er niet op; met meesterproef erbij zijn het er
veertien van de zestien), bij python en algoritmes zeven van de veertien. Daarmee twee runs: 166 en 178 s, waarin hooguit één deel wachtte
(16 s). De ondergrens is er voor een lege cache: dan bouwt elke job van
`voorraad` zijn cursus zelf. Met precies wat er over was (vier tegelijk)
waren veertien builds pas na 222 s klaar, wachtte `cross-links` daarop en
duurde de run 270 s; met de helft 190 s. Zo'n lege cache is zeldzaam (hij
ontstond hier doordat de proef een wijziging in `packages/shared` buiten de
vergelijking hield). Het langste deel van algoritmes meet 137 tot 141 s
(één keer 166): onder de 165 s komt zo'n run niet.

Wie zo'n run naspeelt: een regel commentaar in de opmaak verandert de build
niet (de minifier haalt hem weg). De tweede run vond dan het merkje van de
eerste en sloeg het meten over (115 s). Een proef die echt moet meten, voegt
een opmaakregel toe.

**Tests die elkaar niet raken, delen een proces** (december 2026). Vitest gaf
elk testbestand een eigen, schone omgeving, en elk bestand laadde dus opnieuw
wat het importeert. Met 387 bestanden was dat het grootste deel van de tijd:
de suite duurde lokaal 54 s, terwijl de tests zelf samen 50 s rekenen op vier
cores. `vitest.config.ts` heeft nu twee projecten. In `gedeeld` (330
bestanden, `isolate: false`) delen de bestanden van een proces wat daar
geladen is; `apart` (de rest) draait zoals eerst. Lokaal 33 tot 36 s. Wat
apart draait, leest de config bij de start uit de bron (`MOET_APART`):

- **een componenttest (`*.test.tsx`) of een test met `@vitest-environment`**:
  zonder isolatie en in één proces vielen twee tests van `LesTabs` om;
- **een test die `vi.` gebruikt.** `vi.mock` vervangt een module alleen als
  die nog niet geladen is. In een gedeeld proces had een eerder bestand de
  echte al geladen, en viel `store.test.ts` van de editor om op "indexedDB is
  not defined".

Wat die regel niet ziet, is een test die een global of een pakket van buiten
blijvend verandert zonder `vi`. Zo registreerden drie tests van robotica
Blockly elk opnieuw ("Extension … is already registered"): `registreer`
herkende de instantie aan het object van `import * as B`, en twee bestanden in
één proces krijgen elk een eigen object om dezelfde Blockly. Hij kijkt nu naar
`B.Blocks`. Welke bestanden een proces delen, wisselt per run, dus zo'n test
valt maar soms om. Daarom draait de nachtelijke run het gedeelde project ook
in één proces en in een willekeurige volgorde (stap Tests in een willekeurige
volgorde; het getal van de dag is de volgorde). Naspelen:
`pnpm exec vitest run --project gedeeld --maxWorkers=1 --sequence.shuffle.files --sequence.seed=<getal>`.
Maak de test dan zuiver, of zet hem met een reden in `OOK_APART`. Acht
volgordes waren lokaal groen; vóór de twee reparaties vielen vier van de vijf
om. `test-isolatie.test.ts` legt de verdeling vast. `--pool=threads` is ook
geprobeerd: vitest stopt dan met SIGABRT.

In CI is de winst kleiner dan lokaal, en in de duur van een run niet terug te
zien. De runners van GitHub verschillen een factor 1,8 in snelheid; de
dekkingsrun van de python-runner (4,3 tot 7,9 s) is er een maat voor. In
zeventien volle runs duurde de suite 10,4 tot 11,4 keer zo lang als die
dekkingsrun (50 tot 88 s), in vier runs erna 7,6 tot 8,3 keer (37, 47, 57 en
59 s): ruim een kwart minder op een gelijke runner. De job `test` is in een volle
run klaar na 71 tot 102 s (mediaan 92, was 110). Een smalle run draait met
`vitest related` een honderdtal tests die lessen lezen, en daar is het
rekenen zelf het meeste werk: 28 tot 29 s op trage runners, tegen 24 s op een
snelle ervoor. Tot de check `build` duurden drie smalle runs 87, 89 en 95 s
(was 82 tot 87 s), en drie volle runs zonder meten 142, 205 en 322 s (was 141
tot 176 s). In de run van 205 s wachtten twee delen van `schermen` honderd
seconden op een runner, in die van 322 s bleef het ophalen van een artifact
in twee jobs 181 s hangen; dat ligt aan GitHub, niet aan de wijziging. Wat
een volle run nu bepaalt, zijn `blokken`, `fullstack` en de rooktest van de
speeltuin (elk klaar na 100 tot 145 s) en het wachten op runners. De winst
zit dus vooral lokaal (`pnpm test` in 35 s) en in het moment waarop
`publiceer` kan beginnen.

**`tekst` wacht op de builds, al gebruikt hij ze niet.** In een volle run
willen na `plan` de zestien builds, test, checks, blokken en fullstack een
runner: twintig, precies wat GitHub tegelijk geeft. Met `tekst` erbij wachtte
één build een halve minuut (in twee runs die van home en die van ide, 35 en
32 s), en op de hele build-matrix wachten cross-links, de rooktests en het
meten van de schermen. `tekst` telt niet mee voor de check `build` en wacht
daarom zelf (`ci-poort.test.ts`, dat ook eist dat er na `plan` geen lange job
bij komt). Met een zeventiende cursus wacht er weer een build: laat dan de
kortste job wachten, of neem het verlies. Meesterproef is die zeventiende, en
het verlies is genomen: zijn build is de kortste van allemaal. Gemeten in vier volle runs: geen
build wachtte meer (hoogstens 6 s), de matrix was klaar na 76 tot 90 s
(mediaan 82, was 94) en de tweede golf begon na 79 tot 93 s (mediaan 85, was
101). De prijs: in een smalle run staan de meldingen van `tekst` er een halve
minuut later (na 81 tot 97 s in plaats van 48 s), en in een volle run met
meten wacht `tekst` zelf achter de delen van `schermen`.

**Een rode nachtelijke run meldt zich.** Eerst stond hij alleen in de lijst
van Actions. De job `nachtmelding` draait na de check `build`: bij een rode
nacht opent hij het issue "De nachtelijke run van CI is rood" met de run en de
rode jobs, bij een volgende rode nacht zet hij er een regel onder, en bij de
eerstvolgende groene nacht sluit hij het. Een afgebroken run is geen oordeel.
Alleen een issue dat de workflow zelf opende telt, en alleen deze job mag
issues schrijven. De keuze staat in `packages/shared/nachtmelding.js`
(`nachtmelding.test.ts` speelt elk geval na), het ophalen en schrijven in
`scripts/nachtmelding.mjs`. Bij een handmatige volle run draait de melding
droog (`--droog`): hij haalt de issues en de jobs op en zegt wat hij zou doen,
zonder te schrijven. Zo is het ophalen in een echte run nagespeeld ("Besluit:
niets", 66 jobs gelezen). Het openen, aanvullen en sluiten van een issue is
alleen in de test nagespeeld, niet tegen GitHub: de eerste rode nacht is daar
de proef van.

**De job `test` draait `vitest related`, en dat loopt de imports af zonder
mocks.** Een test die een onderdeel met `vi.mock` vervangt, is in `pnpm test`
groen, ook als Vite dat onderdeel niet kan lezen. `related` leest het wel. Een
site schrijft JSX ook in een `.js` (Docusaurus vertaalt die, Vite niet): sinds
een test de speeltuin van play importeerde, en die de `CodeEditor.js`, was de
job rood bij elke PR die geen globaal bestand raakte. De stap `jsMetJsx` in
`vitest.config.ts` vertaalt een `.js` onder `src/` van een site eerst, en
`packages/shared/vitest-js-met-jsx.test.ts` legt elk zo'n bestand langs Vite
met die config. Lokaal naspelen wat CI doet: `node scripts/wijzigingen.mjs plan
--base origin/main --uit changed.json`, en dan vitest met de uitvoer van
`node scripts/wijzigingen.mjs vitest changed.json`.

**De job `schermen` meet of elk scherm past**, per gebouwde cursus met
les-tabbladen: `meet-les-tabs.mjs --bronnen=changed.json --streng`. Een
gewijzigde lespagina wordt gemeten (`packages/shared/meet-selectie.js` zoekt
de les met hetzelfde adres: nummers, `slug` en `id` zoals Docusaurus); een
onderdeel, de opmaak, een deel of een package meet de hele cursus, ook als
er daarnaast een les veranderde (`schermen.viaPakket`: het package waar de
cursus van afhangt). Verandert de meting zelf (het meetscript, de
uitzonderingen, `meet-selectie.js`), dan meet hij elke cursus met tabbladen,
met de build uit de cache: de job `voorraad` zet een cursus die deze run
niet bouwt er één keer in (`voorraadSites`), en anders bouwt hij hem zelf.
Een test, de tests van de lessen (`docs-tests/`), de notities van de cursus
en een `_category_.json` raken geen scherm en tellen niet mee
(`raaktGeenScherm`). Een cursus die helemaal gemeten wordt, verdeelt het plan
over meer runners (`schermenMatrix` in `wijzigingen.js`: veertig
lespagina's per runner, hoogstens zes per cursus en twintig samen, de
grootste vooraan; een pagina zonder tabbladen telt voor een kwart,
`lesGewicht`; `--deel=2/6` meet elke zesde les, `deelVan` in
`meet-selectie.js`); op één runner kostte algoritmes zestien minuten,
terwijl de rest van CI na drie minuten klaar was, en met 23 delen wachtte
een deel op een vrije runner. Of een cursus helemaal gemeten wordt, beslist
`heleSite` in `meet-selectie.js`, voor het plan en het meetscript dezelfde.
Een les die niet binnen dertig seconden laadt, opent het meetscript nog één
keer (`laad`): één hapering liet anders de meting van een hele cursus
omvallen. Met
`--streng` faalt hij bij een scherm dat op 1280×720 of 1366×768 te lang is,
zijwaarts schuift, een rij tabbladen op twee regels, afgesneden code, een
Python-editor die minder dan vijf regels laat zien, of een
dubbele id, ook op een pagina zonder tabbladen (daar ook afgebroken code),
en bij een gewijzigde les die hij niet in de build vindt
(`moetGemetenWorden`); een bewuste uitzondering staat met een reden in
`scripts/meet-les-tabs-uitzonderingen.json` (de overzichten van de
python-projecten). Hij meet zoals een schoolcomputer met Windows: klassieke
schuifbalken van 15 pixels, de volledige Chromium (`channel: 'chromium'`; de
headless shell tekende tekst en schuifbalken anders, en in CI viel daar code
af die in Chromium paste), alleen aanvragen naar de eigen server (een
aanvraag naar buiten bleef op de runner hangen), en per scherm wachten op
de lettertypen. Met die schuifbalken pasten er bij de invoering in zes
cursussen een paar schermen niet meer; die zijn ingekort of gesplitst, en
`pasCode` rekent opnieuw nadat `speling` een codevak laat schuiven.

**Een scherm dat niet past, meet het script een halve seconde later nog
een keer** (`pastNiet` in `meet-selectie.js`). De les rekent na een wissel
van tabblad zelf nog (kleinere letters, de vrije ruimte, een lettertype dat
binnenkomt), en op een drukke runner was dat na de vaste wachttijd niet
altijd klaar: in robotica viel er in één run 12 px code af op een scherm dat
in de runs ervoor en lokaal paste. Past het de tweede keer wel, dan staat
het als waarschuwing in het verslag; past het dan nog niet, dan is de job
rood.

**De meting wacht niet langer dan nodig** (november 2026). Een brede run
duurde ruim zeven minuten, waarvan de job `schermen` er vijf nam; de rest
was na krap drie minuten klaar. Nu duurt hij 3:53: een deel van `schermen` meet
in een tot anderhalve minuut, en het laatste is klaar na 228 seconden. Wat
er anders is, elk met dezelfde uitkomst per scherm als ervoor (nagemeten op
zeven cursussen):

- **Het script wacht tot het scherm stilstaat** (`wachtOpRust`), in plaats
  van een vaste 550 ms na elke klik: 150 ms lang dezelfde maten, geen beeld
  dat op zich liet wachten, elk lettertype en plaatje binnen, geen aanvraag
  meer onderweg, en geen onderdeel dat zegt dat het nog laadt
  (`data-status="laden"`, het blokprogramma van robotica; dat krijgt acht
  seconden). Met de vaste wachttijd mat het script twee schermen van
  robotica voordat de blokken er stonden. Een onderdeel dat later op zijn
  scherm komt, zet dus `data-status="laden"` tot het er is.
- **Een klik op een tabblad of stap gebeurt in de pagina** (`klikIn`): een
  klik van Playwright wacht een kwart seconde tot de knop stilstaat.
- **Zonder `--klik` laadt de runtime van Python niet**: elke les opent drie
  keer in een verse context en haalde en compileerde Pyodide elke keer. Een
  veld staat er dan zoals in de eerste seconden van een les, en moet dus
  even hoog zijn terwijl Python laadt en erna. Het veld van de python-cursus
  was dat niet (op een telefoon 35 pixels lager tijdens het laden; 45 van de
  2181 metingen hingen af van hoe ver het laden was); het vak van de uitvoer
  staat er nu al tijdens het laden, en de rooktest van de speeltuin meet in
  Chromium dat de hoogte gelijk blijft. Een nieuw veld met Python: houd het
  even hoog, en laat de rooktest het meten. `--met-python` laadt de runtime
  wel.
- **Een job met Chromium installeert alleen de root** (`map: .` van
  `node-pnpm`) en haalt Chromium zonder `--with-deps`: de bibliotheken staan
  op het image, en apt haalde er in dertig seconden alleen lettertypen bij
  die de lessen niet gebruiken: de tekst komt uit de lettertypen van de
  site, en de losse tekens daarbuiten (▶ ✓ →) dekt DejaVu Sans, dat op het
  image staat. Start Chromium niet, of heeft het image geen lettertype met
  ▶ meer, dan komen de pakketten er alsnog bij (`ci-setup.test.ts`).

Lokaal, vier lessen tegelijk: een derde van algoritmes 399 → 143 seconden,
python 735 → 243, robotica 324 → 186, play 199 → 120, godot 167 → 88, web
154 → 97, linux 108 → 58. `--vaste-wacht` meet zoals eerst, `--profiel` zegt waar de
tijd blijft (laden, klikken, wachten, meten). Meer dan vier lessen tegelijk
helpt niet: de meting is dan niet meer stabiel. Wat een brede run nu nog
ophoudt, zijn de runners: bij de start van `schermen` lopen er naast de
twintig delen nog zeven jobs, dus zes of zeven delen wachten een halve
minuut. Minder delen maakt elk deel langer; dat wint hooguit twintig
seconden.

**Het meetscript ziet ook een pagina die React opnieuw opbouwt** (januari
2027, `isHydratieFout` in `meet-selectie.js`; met `--streng` altijd een fout).
Leest de browser de HTML van de build anders dan React, dan gooit React de
pagina na het laden weg en tekent hij hem opnieuw (#418): hij verspringt, en
wat de leerling al aanklikte is weg. Geen job zag dat, want daarna staat de
pagina er gewoon. Van de 1358 pagina's van alle cursussen waren het er twee:
een `<summary>` met de tekst op de regel eronder (MDX maakt er een alinea van,
en de browser haalt de `<summary>` eruit) en een link binnen een `<iframe>`.
`html-in-lessen.test.ts` noemt die twee vormen al in de bron, met het
regelnummer.

**Een job die Chromium installeert, heeft een grens.** `playwright install`
duurt zeven seconden, en bleef op één runner een half uur staan; zonder
grens wacht de workflow zes uur, en de check `build` wacht mee. De stap
stopt na drie minuten en probeert het één keer opnieuw, en de jobs
`browser`, `terminal` en `schermen` hebben `timeout-minutes`
(`ci-setup.test.ts`).

**De git-simulator wordt naast een vaste git gelegd**: de job `test` bouwt
git `GIT_VERSIE` (nu 2.56.1) zelf, eenmaal en daarna uit de cache, want de
git van de runner veranderde zonder aankondiging. De cache-sleutel noemt het
image (`ImageOS`): de git is tegen de bibliotheken van dat image gelinkt.
`echte-git.test.ts` eist in CI die versie, en `git --version` in de
simulator zegt dezelfde (`GIT_VERSIE_SIMULATOR`). Een nieuwere git volgen is een bewuste stap: `GIT_VERSIE`
ophogen en de simulator bijwerken; `naast-git.test.ts` noemt dan elk
verschil tegelijk, en `ANDERS_IN_243` laat hem ook lokaal met git 2.43
draaien.

**Het meetscript is opgedeeld** (januari 2027). `meet-les-tabs.mjs` was één
bestand van 1446 regels dat meteen begon te meten: geen test kon er iets van
uitvoeren, en wat ervan vastlag, was een regex op de bron. Het opent nu alleen
de lessen en houdt de metingen bij; de rest staat in `scripts/meet/`. De
uitvoer is naast die van het oude script gelegd, op dezelfde builds: 846
metingen van web en linux, ook met `--klik`, `--open` en `--json`, en een build
met een expres kapotte opmaak (164 fouten), elke keer teken voor teken gelijk.
Twee dingen zijn daarna veranderd, omdat het script "Elk gemeten scherm past" zei
waar dat niet gemeten was of niet klopte: een `--les=` die geen les raakt, is een
fout (ook naast een die dat wel doet), en met `--klik --streng` telt ook een
scherm dat na een klik niet meer past. CI klikt niet.
