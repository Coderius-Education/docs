# Coderius — gedeelde instructies

Deze map bevat twee soorten repos:

- **`*-docs/`** — Docusaurus-leersites. Volg de schrijfstijl, het didactisch kader en de schrijfskills hieronder.
- **`play/`** — Python-bibliotheek. Library-conventies, géén docs-conventies; zie `play/CLAUDE.md`.

Elke repo heeft zijn eigen `CLAUDE.md` met uitsluitend project-specifieke aanvullingen (lesvolgorde, naam-prefixen, lab-framing, …). Die wordt automatisch bovenop deze gids geladen.

## Preview-links

Elke branch krijgt per vak automatisch een preview op
`https://<branch-met-streepjes>--<vak>.preview.coderius.nl/<pad>/`, net zoals een
cursus in productie onder de host van zijn vak staat — de `/` in de branchnaam
wordt een `-`, `<vak>` en `<pad>` komen uit de registry. Voorbeeld: branch
`claude/status-ttlwfx` + site `play` →
`https://claude-status-ttlwfx--informatica.preview.coderius.nl/play/`. De vorm
`<branch>--<site-id>.preview.coderius.nl` (van vóór de vakken) geeft "onbekende
host". Een cursus die nieuw is in de registry of een nieuw pad krijgt, kent de
hosting pas na de merge: zijn preview werkt dan nog niet. Zet in elke
PR-beschrijving de preview-links van de aangepaste sites.

## Vakken en mappen

Elke cursus hoort bij een vak en staat in `sites/<vak>/<id>/`
(`sites/informatica/python/`); de homepage staat in `sites/home/`. Online staat
een cursus onder een pad van de host van zijn vak:
`https://informatica.coderius.nl/python/`. Vak, pad en URL komen uit één bron,
de registry `packages/shared/sites.js` (`SUBJECTS`, `siteDir(id)`,
`sitesOfSubject(vak)`); `createConfig({ siteId })` leidt er `url` en
`baseUrl` uit af. Scripts lopen via de registry over de sites, Python via
`scripts/sites-json.mjs`. Een kale `<a href="/…">` of `<img src="/…">` in JSX
of MDX krijgt de baseUrl niet; gebruik `<Link to>`, `useBaseUrl` of een
markdown-link (`packages/shared/baseurl.test.ts` bewaakt dat). De oude
subdomeinen (`python.coderius.nl`) sturen alleen nog door; een link ernaartoe
is een fout in de CI-job `cross-links`.

## Werk van het oude adres

Wat een leerling op een oud subdomein bewaarde (`web.coderius.nl`), staat in de
browseropslag van die origin; de cursus op de vak-host kan er niet bij. Een site
met zulke opslag geeft `createConfig` een `oudeOpslag` mee (oude sleutel ->
nieuwe, zie `packages/shared/oude-opslag.js`). Dan komt er een losse pagina op
`<oud-subdomein>/oud/overzetten/` en een route `/overzetten` die het werk
overneemt; docs-management laat `/oud/` op het oude subdomein staan via
`legacy_paths` in `sites.json`. Hernoem je een opslagsleutel, pas dan `naar`
mee aan: `oude-opslag.test.ts` faalt als de nieuwe sleutel niet meer in de code
staat. De IDE heeft een eigen variant (`sites/informatica/ide/.../Overzetten`).

## Links tussen cursussen

Elke link naar een pagina in lestekst is een site:-link,
`[tekst](site:<cursus>/<pad>#anker)`, ook binnen de eigen cursus (stijlgids §12);
`packages/shared/plugins/site-links.js` zet hem bij de build om. De vorm bewaakt
`packages/shared/links-in-lestekst.test.ts`. Docusaurus controleert alleen links
binnen de eigen site; de CI-job `cross-links` legt na de builds elke href in de
gebouwde HTML, ook die van `<Voorkennis>`, tegen de build van de doelsite, met
ankers (de waarheid). Lokaal: `pnpm cross-links` na `pnpm build`. Oude links
omzetten: `node scripts/zet-links-om.mjs` (na `pnpm build`).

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

## Een les verhuizen

Een les die een ander adres krijgt (nieuwe map, nieuw nummer) laat oude links
van buiten de site (werkbladen, bladwijzers, zoekresultaten) op een 404
uitkomen. Geef de oude adressen mee als `omleidingen: [{ van, naar }]` aan
`createConfig`; `packages/shared/plugins/omleidingen.js` zet na de build op elk
oud adres een pagina die doorstuurt, en weigert een oud adres waar weer een
echte pagina staat. De python-cursus houdt de lijst bij in
`src/data/omleidingen.ts`, met een test die eist dat elk doel een les is.

## Pyodide

Elke site die Python in de browser draait (python, ctf, ide, algorithms,
play), serveert dezelfde Pyodide zelf onder `<baseUrl>pyodide/`: geen CDN,
want schoolnetwerken blokkeren die. De versie staat exact in de catalog
(`pyodide` in `pnpm-workspace.yaml`). De runtime staat niet in git: een site
met `pyodide` als devDependency krijgt hem van `createConfig` bij start en
build uit `node_modules` (`packages/shared/config/pyodide-runtime.js`). Wat
niet op npm staat, de wheels van pakketten als matplotlib, pygame-ce of
fastapi (de IDE), staat
in `static/pyodide/` van de site en komt uit `haal:wheels`; na een upgrade
haalt de workflow `pyodide-wheels` ze zelf op en commit ze op de branch. Een
site die de gedeelde lader (`CodeExercise`, `PythonPlayground`, de editor)
gebruikt, zet het adres met `setPyodideBaseUrl` in een clientModule; zonder
die regel geeft `getPyodide` een fout. `pyodide-kopie.test.ts` en
`pyodide-adres.test.ts` in `packages/python-runner` bewaken dat: geen runtime
in git, de hele wheel-keten met de checksums uit de lock, overal dezelfde
versie, en geen CDN in de bron. Upgraden:

1. De versie in de catalog bumpen en `pnpm install`. Draait de nieuwe
   Pyodide een andere Python (3.13 → 3.14), dan ook `python_versie` in de
   SITES-tabel van `scripts/draai-python-blokken.py` en `python-version` van
   de job `blokken` in `build.yml`; het script stopt anders met die melding.
2. `PYODIDE_VERSION` in play's `engine.js` mee (de cachesleutel van zijn
   service worker), en play's pymunk-wheel als de `abi_version` van Pyodide
   verandert (`scripts/play-wheels.py`, zie `sites/informatica/play/CLAUDE.md`).
3. Pushen, en de wheel-commit van de workflow afwachten. Tot die er is, is
   `pyodide-kopie.test.ts` rood op de ontbrekende wheels.
4. In de preview de matplotlib-lessen van algorithms en een play-voorbeeld
   nalopen: of een grafiek of een spel er goed uitziet, ziet geen test.

De job `build` zet na elke site-build `.gz` en `.br` naast elk tekstbestand en
elke wasm (`scripts/comprimeer.mjs`, logica in `packages/shared/comprimeer.js`),
zodat ze in `<site>-static` zitten. Dat helpt alleen als de hostingbackend ze
ook serveert (nginx `gzip_static`/`brotli_static`, Caddy `precompressed`), met
`Content-Encoding` en het Content-Type van het origineel. Een python-les laadt
op 20 Mbit/s dan in 4,8 s in plaats van 8,2 s; de wasm van Pyodide gaat van
8,6 naar 2,2 MB. De rooktest in de job `browser` serveert de `.br` zoals zo'n
server en eist dat Pyodide er gewoon mee start.

Of de browser Pyodide bewaart, hangt ook af van de headers van de hosting; met
`no-store` kwam hij bij elke les opnieuw over de lijn. Daarom krijgt elke site
met Pyodide en zonder eigen PWA (play heeft er een, `src/sw.js`) van
`createConfig` een service worker op `<baseUrl>pyodide-sw.js`
(`packages/shared/pyodide-cache/sw.js`, plugin `plugins/pyodide-cache.js`,
alleen in een productie-build). Hij bewaart alleen wat onder
`<baseUrl>pyodide/` staat, en alleen wat klopt: de build zet de sha256 van elk
bestand daar in de service worker (`INHOUD`), en een bestand dat die
vingerafdruk niet heeft, geeft hij niet door en bewaart hij niet. Leerlingcode
draait in python, ctf, ide en algorithms op de origin van de site en kan via
`import js` in Cache Storage schrijven; zonder die controle draaide een
vervalste `pyodide.asm.js` na één run bij elk volgend bezoek mee. Elke versie
heeft een eigen cache, en bij het activeren gaan die van eerdere versies van
de cursus weg. `pyodide.js` vraagt hij altijd aan het netwerk (`no-cache`);
heeft de server al een andere dan de service worker kent, dan krijgt die
pagina alles van het netwerk, zodat hij nooit twee versies mengt. Een lader
moet dus altijd eerst `pyodide.js` laden. `pyodide-cache.test.ts` speelt dat
na; de rooktest controleert in Chromium dat een derde bezoek alleen
`pyodide.js` nog van de server haalt, en dat een vervalste `pyodide.asm.js` in
de cache niet draait. Weghalen kan alleen met een `sw.js` die zichzelf
afmeldt; een site zonder het bestand laat de oude service worker gewoon staan.

## Types en lint

**Ook de gewone JavaScript gaat langs TypeScript** (januari 2027). Twintigduizend
regels `.js`, `.jsx` en `.mjs` (de planner van CI, `les-tabs.js`, de speeltuin van
play, de oefenterminal van linux, elk script) las geen enkele controle op types:
`allowJs` stond aan en `checkJs` niet. `tsconfig.javascript.json` zet hem aan; een
parameter zonder type mag daar (`noImplicitAny: false`), want die bestanden
schrijven hun types in JSDoc. Wat vastligt, elk met een test:

- **Een package of site met `.js` in `src` heeft een `tsconfig.js.json`**, en zijn
  `typecheck` draait die ook; `scripts/tsconfig.json` doet elk los script, ook die
  in `packages/*/scripts` en `sites/*/*/scripts`, met `pnpm typecheck:scripts`
  (`typecheck.test.ts`). Daar staat `strictNullChecks` uit: een rooktest die een
  element niet vindt, hoort te stoppen.
- **Een `.d.ts` die met de hand naast een `.js` staat, noemt precies wat die
  exporteert** (`declaraties.test.ts`). TypeScript leest dan alleen de `.d.ts`:
  `blokkenNodig` van `wijzigingen.js` stond er niet in.
- **Een ref of state die leeg begint**, krijgt zijn type erbij:
  `useRef(/** @type {HTMLDivElement | null} */ (null))`. Zonder is hij voor
  TypeScript altijd leeg.
- `tsconfig.base.json` weigert ook een variabele die niemand leest, een functie die
  maar soms iets teruggeeft en een `case` die doorvalt; `biome.json` weigert een
  ongebruikte import, variabele of parameter. Een parameter die er moet staan,
  begint met `_`.

`noUncheckedIndexedAccess` staat bewust uit: 3078 meldingen, bijna allemaal een
index die klopt, en dan komt er overal een `!` achter.

**De verbinding met een microcontroller staat op één plek**,
`packages/shared/micropython` (`serial.ts`, `bestanden.ts` en `foutmeldingen.ts`), voor de editor van
robotica en de Online Editor. Het waren twee kopieën, en een reparatie in de ene
kwam niet in de andere: trok een leerling de kabel eruit, dan wachtte de Online
Editor tot de tijd om was. Nu stopt de run meteen, en zegt hij in het Nederlands
wat er misging (`friendlyError`, `MicroPythonRunner.test.tsx`).

## Afhankelijkheden bijwerken

Dependabot kijkt op de eerste van de maand of er nieuwere versies zijn
(`.github/dependabot.yml`), voor npm (de hele workspace, ook de catalog) en
voor de GitHub Actions. Elke PR raakt de lockfile of `.github/`, en dat is een
brede CI-run; daarom gaan de kleine versies samen in één PR (groep `klein`),
Docusaurus als geheel in een tweede (de catalog zet elk `@docusaurus`-pakket
op dezelfde versie), en Playwright en TypeScript elk in een eigen: een nieuwe
Chromium kan een scherm anders meten, en een nieuwe TypeScript keurt code af
die eerst goed was. Pyodide gaat niet mee: die upgrade is de procedure
hierboven, en een PR van Dependabot kan de wheels niet committen. Monaco gaat
ook niet mee: de editor staat als gecommitte kopie in
`packages/editor/static/monaco`, en vanaf 0.53 is de distributie anders
opgebouwd. Upgraden is de versie in de catalog ophogen, `pnpm --filter
@coderius/editor copy:monaco`, `monaco-kopie.test.ts` bijwerken en de IDE in
de preview nalopen. xterm en zijn addons komen samen in een eigen PR (groep
`xterm`): addon-fit 0.11 hoort bij xterm 6, en kwam in de groep `klein` los
omhoog terwijl de oefenterminal van linux nog op xterm 5 stond. xterm 6
schuift met een eigen schuifbalk en laat het oude vak eromheen staan: zonder
twee regels in de opmaak van de terminal stond er een zwarte rand omheen en,
met de schuifbalken van Windows, een lege witte schuifbalk ernaast. CI zag
dat niet; het stond alleen in beeld. Een grote
versie van React, Docusaurus, TypeScript of biome opent hij ook niet; dat is
een bewuste stap. Blockly ook niet: `@leaphy-robotics/leaphy-blocks` en
Easybloqs zelf staan op Blockly 12, en met 13 ernaast verdween het woord
"anders" uit een blok van de Golfbot terwijl elke test groen was. Blockly 13
komt mee als leaphy-blocks hem vraagt; `lockfile.test.ts` eist één Blockly.
SvelteKit 3 en `adapter-static` 4 ook niet: die overstap is een eigen klus
(`sites/home/CLAUDE.md`). Versie 6 van `@fontsource/*` ook niet: het script
voor de logo's leest `.woff`, en dat zit er niet meer in. De letters van de
sites (`@fontsource-variable/*`) gaan wel mee, maar vergelijk bij een grote
versie eerst de breedte van de tekens (fontTools, `hmtx`): in Literata 6.0.0
waren 363 tekens anders van breedte, in 6.0.4 geen een. Literata staat daarom
nog op 5. Een versie wacht een week na zijn release (`cooldown`).
`packages/shared/dependabot.test.ts` pint die keuzes vast. Groene CI zegt niet
alles: bekijk in de preview van zo'n PR een les met een oefenveld, een
matplotlib-les van algorithms en een play-voorbeeld. Beveiligingsupdates
staan hier los van: die zet je aan in de instellingen van de repo (Code
security).

Een PR van Dependabot draait met een token dat alleen mag lezen en zonder
secrets. `build.yml` heeft die niet nodig; een workflow die op de branch
moet committen (`pyodide-wheels`) kan dat daar niet.

**De lockfile van een PR van Dependabot herbouw je in een schone map.**
Dependabot werkt hem bij met `pnpm update`, en dat laat een oude versie staan
waar een bereik hem nog toelaat. Bij de eerste run stonden er zo twee
Docusaurussen in (de build van robotica stopte), twee Reacts (twintig
testbestanden rood) en twee keer `@codemirror/state` (de editors van play en
robotica laadden niet); `dependabot.test.ts` en `lockfile.test.ts` zijn dan
rood. In januari 2027 stond `@lezer/common` er dubbel in: lessen van web met
een oefenveld crashten, en de job `schermen` viel om op een paneel dat weg was. Herstellen: in een verse checkout zonder `node_modules` (een
`git worktree`) de lockfile van main nemen en `pnpm install --lockfile-only`
draaien. Een `node_modules` van een andere branch telt mee: pnpm nam er
varianten uit over, acht kopieën van `@docusaurus/core` waar main er vier
had. `pnpm dedupe` haalt weg wat een pakket van buiten nog op de oude versie
houdt (Docusaurus 3.10.1 via de zoekplugin), maar kiest daarbij de nieuwste
versie die er is, ook een van gisteren. De wachttijd van een week geldt
alleen voor wat Dependabot voorstelt, niet voor wat pnpm binnen een bereik
kiest: bij de eerste herbouw van de groep `klein` kwamen er achttien versies
jonger dan een week mee. Met pnpm vanaf 10.16 houdt de installatie zich er
wel aan:
`npx pnpm@10.34.9 install --lockfile-only --config.minimum-release-age=10080`
(met `npm_config_manage_package_manager_versions=false`, anders start hij de
pnpm uit `packageManager`). De pnpm van de repo leest die lockfile daarna
ongewijzigd. De pnpm van de repo haalt
bij `--lockfile-only` bovendien de regels met `libc` weg (74 werden er 3, net
als bij Dependabot): kijk de diff daarop na. Onze eigen packages hebben Docusaurus, React en `typescript` als
devDependency uit de catalog (`dependabot.test.ts`, `lockfile.test.ts`,
`pakketten.test.ts`): met alleen een peer `*` bleven ze op de oude versie
staan, en zonder `typescript` gaf dezelfde invoer wisselend vier of zes
kopieën van `@docusaurus/core`.

**Beveiligingsmeldingen los je op in de lockfile** (januari 2027: `pnpm audit`
van 161 naar 48). Bijna alles zit in pakketten waar Docusaurus van afhangt,
en Dependabot kijkt niet naar zo'n pakket zolang er geen eigen versie van in
een `package.json` staat. In een schone `git worktree`, met de namen uit
`pnpm audit --json`:
`npx pnpm@10.34.9 update -r --lockfile-only --no-save --depth 100 --config.minimum-release-age=10080 <pakketten>`.
Gaat `caniuse-lite` mee, leg de lijst van `npx browserslist` dan ernaast: die
bepaalt voor welke browsers we bouwen (de ondergrens bleef Chrome 109 en iOS
18.5). Wat overblijft, vraagt een grotere versie dan Docusaurus, workbox of
SvelteKit 2 toelaat, en draait alleen bij het bouwen of in de
ontwikkelserver; dwing dat niet af met `overrides`.

## Browsers

Voor welke browsers de sites gebouwd worden staat in één bestand,
`.browserslistrc` in de root; een site zet er geen eigen `browserslist` naast.
Zonder dat bestand zette de babel-preset van Docusaurus alles om naar ES5 in
losse modus, en dan wordt `[...x]` `[].concat(x)`: een Map, Set of string
wordt een lijst met één element. Dat zie je alleen in de browser, want node
draait de bron zonder omzetting. Sinds Docusaurus Faster vertaalt niet babel
maar de swc in Rspack (`builtin:swc-loader`) de code, met dezelfde
browserslist. `packages/shared/browsers.test.ts` bouwt vanuit elke site een
proefbestand met de vertaler die de build gebruikt (Rspack met de loader en
de minifier van Docusaurus, of babel als `swcJsLoader` uit staat) en voert
het resultaat uit.

## Huisstijl

Kleuren, letters en de logo's van elke cursus komen uit
`packages/shared/huisstijl/` en worden gegenereerd met
`node scripts/genereer-huisstijl.mjs`; `createConfig` zet merk, naam, favicon en
cursuskleur per site. Stel die niet per site in, pas nooit de gegenereerde
bestanden aan, en zet tekst op een primary-vlak in `var(--coderius-on-primary)`,
niet in `#fff`. Een Infima-variabele overschrijven kan alleen op
`:root:not(#\#):not(#\#)`: een kale `:root` verliest van Infima's
layer-polyfill. Zie `packages/shared/huisstijl/README.md`.

De menubalk van elke cursus past op één regel, vanaf 997 pixels breed
(daaronder klapt hij in een menu). `packages/shared/navbar-breedte.test.ts`
rekent het uit de config uit, met de breedte per letter. Tot en met 1199
pixels (een iPad liggend) zijn de letters kleiner en staan de namen dichter op
elkaar (`css/custom.css`). Past een nieuw item er niet bij, zet de naslag dan
samen onder Hulp (`type: 'dropdown'`), zoals play, robotica en fullstack. Play
had tot januari 2027 negen losse items: tot en met 1366 pixels stonden er drie
op twee regels, en viel de naam van de cursus weg.

Wat WhatsApp of Teams bij een gedeelde link toont (`og:image`), komt ook uit de
huisstijl: `static/img/deelplaatje.png` van elke site, gemaakt met
`scripts/genereer-deelplaatjes.mjs` en gezet door `createConfig`. Zet geen
`image` in de config van een site. Tot januari 2027 toonden zeven cursussen de
dinosaurus van Docusaurus, of een bestand dat niet bestond
(`deelplaatje.test.ts`).

De homepage van elke cursus past in één scherm, footer meegerekend, vanaf
1280×720: de hero en de kaarten (stijlen van `HomepageHero` en
`HomepageFeatures`, gebruikt door `HomepageSections`) zijn compact, en
`ManagedHomepage` zet de klasse `coderius-homepage`. De homepage vult het scherm
tot de footer: een hero gevolgd door een sectie of `main` vangt het grootste
deel van de extra ruimte op, en de kaarten staan gecentreerd in de rest
(`ManagedHomepage/styles.module.css`); zo staat er op een groot scherm geen
leeg vlak onder de kaarten. Wie iets aan een homepage toevoegt, bouwt
de site en meet in headless Chromium dat
`document.documentElement.scrollHeight <= window.innerHeight` op 1280×720 en
1366×768, in licht en donker. Een module-klasse die een maat van Infima wil
overschrijven (`.hero`, `h2`, `h3`, `p`) staat op dezelfde opgehoogde selector,
anders wint Infima stil; `huisstijl.test.ts` bewaakt dat voor de homepages.

De footer staat op elke pagina op één regel (`packages/shared/theme/Footer`,
opmaak in `css/custom.css`): links de cursus (Leerdoelen, Docenten en wat de
site in zijn footer zet), in het midden de licentie als het kleine plaatje
van Creative Commons (`static/img/cc-by-nc.svg`, uit `@creativecommons/cc-assets`),
rechts coderius.nl, Privacy en eventueel Werk van het oude adres. Op een breed
scherm is hij 47 pixels hoog; eerst stond elke kolom met zijn titel onder
elkaar en de licentie in een zin eronder, 270 pixels. `createConfig` maakt de
twee kolommen en haalt een eigen `copyright` weg: de licentie is overal
CC BY-NC 4.0, en een bronvermelding (minimax naar CS50 AI) staat in de les
die de bron gebruikt. Zet geen lange lijst lessen in de footer; daar is de
sidebar voor.

Onder een les met tabbladen staat de footer in beeld als het scherm er
ruimte voor heeft (opmaak van LesTabs). Vorige en Volgende staan daar in de
rij onderaan het tabblad (zie Les-tabbladen), en de rij van Docusaurus onder
de les vervalt; op een pagina zonder tabbladen is die rij een kleine knop
zoals Volgende ("« Vorige: Intro tot HTML"), geen kaarten van 76 pixels met
48 erboven. De lijst met lessen links
telt met `contain: size` niet mee voor de hoogte van de pagina (Docusaurus
maakt hem zo hoog als het venster, en duwde de footer zo altijd net onder de
rand); en `scrollbar-gutter: stable` houdt de les even breed op een scherm
dat schuift en een dat dat niet doet. Onder het paneel kost dat samen 96
pixels: op 1280×720 staat de footer zo in beeld op 171 van de 186 schermen
zonder oefenveld in web en 444 van de 475 in python. Een oefenveld neemt de
ruimte tot de rand zelf, en daar staat hij eronder.

## Kleuren van code

Code heeft in licht en donker dezelfde vorm: een soort code (een getal,
`range`, een sleutelwoord) heeft in beide standen een kleur of in geen van
beide, en cursief is alleen commentaar. Licht was github en donker dracula, en
die kleurden niet hetzelfde: `range` was in donker paars en in licht zwart
(issue 223), `for`, `in` en `print` waren in donker cursief (issue 224), en
getallen in donker wit (158). De thema's staan in `packages/shared/prism-thema.js`
(de codeblokken van elke cursus en de editor van python-runner); de
CodeMirror-editors van play en robotica halen er hun lichte en donkere stijl
uit met `codeMirrorStijlen` (lijst `CODEMIRROR`), in plaats van de standaard
van CodeMirror in licht en oneDark in donker. `prism-thema.test.tsx` en
`codemirror-kleuren.test.ts` leggen de regel vast; een nieuw thema of een
nieuwe editor gaat langs dezelfde tests. De IDE (Monaco, `vs` en `vs-dark`) en
web (één donker thema) hadden het verschil niet.

**Een gemarkeerde regel code** (```` ```python {2-3} ````, voor het eerst
gebruikt in de proef met voorbeelden in stappen, hoofdstuk Herhalen van
python) heeft de tint van de markeerstift en een balk links
(`.theme-code-block-highlighted-line` in `css/custom.css`, kleuren uit de
huisstijl). In donker is de tint 4%: geel maakt een donkere regel lichter, en
met de 20% die er stond zakte een getal op die regel naar 3,0:1 en een
sleutelwoord naar 3,4:1. De balk draagt daar de markering; hij is een rand en
geen schaduw, want een rand komt ook op papier. `prism-thema.test.tsx` eist dat
Python die op een gewone regel 4,5:1 haalt dat op een gemarkeerde ook doet,
dat geen kleur meer dan een tiende verliest, en dat de balk 3:1 haalt. Een
schermlezer ziet de markering niet: de tekst boven het blok zegt ook in
woorden welke regel nieuw is (`uitgewerkt.test.ts` van python). **Met
regelnummers draagt het vak met het nummer de balk**: daar is een regel een
rij van een tabel (`display: table-row`), en een rand op een rij tekent de
browser niet. In algoritmes, waar elk python-blok nummers heeft, stond de
markering zo zonder balk (`prism-thema.test.tsx`).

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
   daar een test van maken (bij web en python
   `src/docs-tests/schermen.test.ts`, bij robotica
   `src/lego-tests/schermen.test.ts`, bij fullstack
   `src/data/schermen.test.ts`, met `plugins/les-schermen.js`).
5. De docentenhandleiding herschrijven (zie Werkvormen hieronder).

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

**Werkvormen: de schakel naar vakdidactiek.** Elk tabblad heeft een werkvorm:
wat de leerling daar doet (leerdoel, uitleg, stap voor stap, bouwen en
aansluiten, voorspellen, onderzoeken, aanpassen, zelf maken, controleren,
fouten herkennen; bouwen en controleren kwamen met robotica, voor Materiaal,
Aansluiten en de Controlevraag; ordenen met de puzzels van web). De lijst staat in
`packages/shared/werkvormen/werkvormen.json`: per werkvorm de koppen waaraan
je hem herkent, een icoon (paden van een lijntekening, geen emoji) en
minstens één tip van vakdidactiek. Een kop die bij geen werkvorm hoort, is
uitleg; van een rij genummerde opdrachten is de laatste zelf maken
(`laatsteVan`), tenzij de startcode van het oefenveld te lezen is: dan is
een opdracht op code die er al staat aanpassen en een opdracht met een leeg
veld (alleen commentaar) zelf maken (`vormNaarStartcode`; in de
python-cursus begint de helft van de opdrachten leeg). De remark-stap geeft elk `<LesTab>` zijn werkvorm mee en het
tabblad toont het icoon; voor een leerling is het alleen een herkenningsteken.
De betekenis staat in de docentenhandleiding, en dat is ook waar die
handleiding over gaat: `<Werkvormen />` toont de onderdelen van een les in de
volgorde van de les, elk met zijn tip bij vakdidactiek en de paper erbij
(`bron` in `werkvormen.json`, "Auteurs (jaar)"; een tip uit de praktijk heeft
er geen). Alleen de werkvormen die in meer dan één les van de cursus
voorkomen staan erin (python heeft alleen in zijn introductie een leerdoel),
en een `<Voorspel>` in de uitleg telt als voorspellen: de python-cursus heeft
geen tabblad Predict. `<LesWerkvormen les="html-css/koppen-lijsten" />` toont de iconen van
één les (`components/Werkvorm`); de web-handleiding gebruikt hem niet meer,
want de lessen hebben daar dezelfde rij, op de puzzel in zes lessen na. De
gegevens per les komen uit `plugins/werkvormen.js`, die `createConfig` aanzet
bij `lesTabs`: hij leest elke les met de MDX-parser van Docusaurus zelf en
dezelfde stap die de tabbladen maakt, dus de handleiding toont wat de
leerling ziet. `werkvormen.test.ts` eist dat elke tip bij vakdidactiek
bestaat onder dezelfde naam en met dezelfde paper; hernoem je daar een tip of
verander je de bron, pas dan `werkvormen.json` mee aan. De tekst bij een
onderdeel (`doet`) gaat over code. Een cursus waar dat niet klopt (een
terminal, de git-simulator, een challenge op een ander platform), zegt het
zelf: `<Werkvormen doet={{ aanpassen: '…' }} />`; de literatuur blijft
gelijk (linux, editor en ctf, `Werkvorm.test.tsx`).

**Een Parsons-puzzel is een eigen werkvorm** (november 2026, op verzoek van
de opdrachtgever; tip Parsons-puzzels bij vakdidactiek, Parsons en Haden
2006). `<Puzzel code={puzzel} taal="html">` (`packages/shared/components/Puzzel`)
toont de regels van werkende code door elkaar; de leerling zet ze in de goede
volgorde met slepen of met de knoppen omhoog en omlaag (die werken ook met het
toetsenbord en op een telefoon), en Controleer zegt per regel of hij goed
staat, met een teken en een woord. De uitleg (de kinderen) komt als alles
klopt. De les zet hem onder `## Puzzel`: werkvorm `ordenen`, met een eigen
icoon. Wat vastligt, elk met een test (`Puzzel/logica.test.ts`,
`Puzzel.test.tsx`):

- **Het husselen hangt alleen van de code af** (`zaadVan`, `hussel`): de
  server en de browser tekenen dezelfde lijst, en nooit de oplossing zelf.
- **Twee regels met dezelfde tekst zijn te verwisselen**, ook als ze alleen in
  inspringing verschillen (de `}` van een `else` en die van de functie). Is de
  puzzel opgelost, dan staat de code van de les er, zodat de inspringing klopt.
  Niet in Python (`taal="python"`, `isStrikt`): daar is de inspringing de
  opbouw, en een `print` in de loop is een andere regel dan dezelfde erna.
- **De lijst vangt de aanwijzer bij het slepen, niet de regel**: een regel die
  React in de lijst verplaatst, raakt hem kwijt. Met een vinger sleep je aan
  de greep; de rest van de regel scrolt de pagina. Een regel wisselt pas als
  de aanwijzer het midden van zijn buur voorbij is (`plekBij`): over een
  hogere regel, die op een telefoon afbreekt, wisselde hij eerst bij elke
  pixel heen en weer.
- **Na het oplossen gaat de focus naar de uitkomst.** Controleer en Opnieuw
  staan op dezelfde plek, en een tweede Enter gooide de opgeloste puzzel
  anders meteen weer weg.
- **De uitleg staat altijd in de HTML**, dicht (`hidden`) tot alles klopt:
  `cross-links` en de linkcontrole van Docusaurus zoeken een link erin.
- **Een teken geldt voor de plek van toen**: een regel die na Controleer
  verschuift, verliest het.
- **Opgelost is de lijst lager dan ervoor** (de regels sluiten aan als in een
  codeblok), zodat de uitleg erbij past. Het meetscript lost met `--klik` elke
  puzzel op en meet na elke controle (`naPuzzel`).

Een puzzel keurt één volgorde goed. Kies dus code waarvan de volgorde vastligt
als de opdracht erbij staat: geen twee functies of twee `addEventListener`
onder elkaar (die mogen in elke volgorde), en zeg in de opdracht wat boven wat
hoort ("met ketchup boven sambal", "elk label boven zijn veld", "als de loop
klaar is"): wat de opdracht niet vastlegt en toch maar op één manier goed
wordt gerekend, keurt een goed antwoord af.

Vijf cursussen hebben puzzels, elk een paar: web elf, Python acht, algoritmes
vijf, de Lego-auto van robotica twee en fullstack één. Godot, play, linux, de
editor-cursus, ctf en de Golfbot hebben er geen: daar schrijft de leerling
geen regels code in de les, of is de volgorde niet waar het om gaat. Wat in
elke cursus gelijk is:

- **De puzzel staat onder `## Puzzel`**, na de uitleg en vóór de opdracht
  waarin de leerling zulke code zelf schrijft. In web staat de code als
  `export const puzzel` onder de H1; in de andere cursussen in de tag zelf,
  `<Puzzel taal="python" code={`…`}>` (de pre-loader voor inspringing houdt de
  vier spaties).
- **Een puzzel vóór Er gaat iets mis houdt dat tabblad niet tegen**
  (`ordenen` in `LEZEN` van `les-tabs.js`): in de python-cursus staan de
  fouten in de bron vóór de opdrachten, en de build zet ze erna.
- **De vorm heeft één test voor alle cursussen**: `puzzelsIn` en `gebreken` in
  `components/Puzzel/controle.ts` (onder `## Puzzel`, de opdracht zegt "door
  elkaar" en wat de code doet, uitleg bij de goede volgorde, een taal, vijf
  tot twaalf regels van hooguit 62 tekens). Elke cursus heeft een
  `puzzels.test.ts` die dat aanroept en er zijn eigen regels bij zet: de plek
  in de les, hoeveel het er hoogstens zijn, en wat in die cursus om kan.
- **Wat om kan, staat niet in een puzzel**: twee functies, twee
  `addEventListener`, `motor_a` en `motor_b` (de Lego-puzzels zeggen daarom
  met één `print` per tak wat de robot doet), twee losse variabelen. Kan het
  niet anders (`laag = 1` en `hoog = 100` bij binair zoeken), dan zegt de
  opdracht de volgorde.
- **Python en algoritmes rekenen het na**: hun test draait met `python3` elke
  volgorde van de regels die geldige Python is. Bij Python mag geen andere
  volgorde hetzelfde printen; bij algoritmes mag dat alleen als de opdracht
  hem met een zin uitsluit (`VASTGELEGD`). Een andere volgorde die iets
  anders print en toch bij de opdracht past, ziet geen test: de opdracht zegt
  daarom wat boven wat hoort, en wie die zin inkort, maakt de puzzel
  dubbelzinnig.
- **De puzzel gebruikt alleen wat de les al uitlegde.** De eerste puzzel van
  lijst-methoden begon met een lege lijst, `[]`, die de les pas in een
  oplossing gebruikt; hij is vervangen.
- **In web, Python en fullstack is de puzzel een nieuw voorbeeld**, niet de
  code van de les. In algoritmes is het het algoritme van het hoofdstuk, op de
  pagina waar de leerling er daarna een variant van schrijft.

Een nieuwe cursus: registreer `Puzzel` in `MDXComponents` van de site, en geef
hem een `puzzels.test.ts`.

**De docentenhandleiding schrijft niet voor hoe iemand lesgeeft.** Dat is
de standaard (schrijfgids §15); elke cursus met tabbladen heeft hem zo. Hij is een halve pagina: waar de lessen op steunen
(de tabel hierboven, met de literatuur), wat je vooraf wilt weten in drie
regels, en links naar leerdoelen, eindopdracht en nakijker. Wat een leerling
of docent nodig heeft om het materiaal te gebruiken, hoort in het materiaal
zelf: het oefenveld legt zijn knoppen en zijn opslag uit, de nakijker zijn
eigen stappen, de les zijn opbouw. Lesadvies ("bespreek Predict plenair"),
een beschrijving van elke knop en een tabel met alle lessen stonden er wel
in, en zijn weg. De andere cursussen hebben nog de oude handleiding; die
gaat om op het moment dat de cursus tabbladen krijgt, want de tabel
`<Werkvormen />` komt met `lesTabs`.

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
  is (anders schoof de knop Volgende weg bij de eerste klik op Uitvoeren).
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
de uitleg", "in de volgende stap"). De cursus bewaakt dat zelf
(`src/docs-tests/schermen.test.ts` van web en van python,
`src/lego-tests/schermen.test.ts` van robotica; ze lezen een les met
`packages/shared/plugins/les-schermen.js`, dezelfde stap als de build; een
plaatje telt daar als iets dat te zien is, `opTab` is wat er op het tabblad
staat).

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
je iets aanklikt, past niet. Wat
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
regels die veranderen. `src/docs-tests/schermen.test.ts` bewaakt de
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
die het symptoom niet gaven). `src/docs-tests/schermen.test.ts` van godot
bewaakt nu: "hieronder" en "hierboven" per scherm, ook in een lijst; een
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
`src/docs-tests/schermen.test.ts` van play bewaakt de
verwijzingen per scherm, en dat een scherm dat de speeltuin noemt er een
heeft.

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
  (`FOUT_MELDING` in `buildDoc.ts`).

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

## Plaatjes

Een foto of een render hoort als webp of jpg in de repo, hooguit 450 kB. In
januari 2027 was het frame van de Lego-auto een png van 1,5 MB op een plek van
400 pixels breed (als webp 29 kB), en stonden er 38 plaatjes, pdf's en andere
bestanden in `sites/` die geen pagina gebruikte, samen 9,9 MB. Alles in
`static/` gaat mee in elke deploy. `packages/shared/plaatjes.test.ts` houdt de
grens vast en eist dat elk plaatje, elke pdf en elke video ergens bij naam
genoemd wordt. Downloadt de leerling een plaatje en rekent de les met zijn
maten (`platform.jpg` in play, 3000 bij 2000), comprimeer het dan en laat de
maten gelijk.

## Code in MDX-expressies

MDX eet van elke vervolgregel in een `{`…`}`-expressie tot twee spaties op.
Code in `<PyRunner initialCode={`…`} />`, `<CodeExercise>{`…`}</CodeExercise>`
of `<PygbagRunner code={`…`} />` verloor zo de helft van zijn inspringing:
vier spaties in de les, twee in de editor. De pre-loader
`packages/shared/plugins/mdx-inspringing.js` (via `createConfig`, dus op elke
site) zet die twee spaties er vóór het parsen bij, zodat MDX precies de bron
overhoudt. Schrijf code in een les dus gewoon met vier spaties;
`packages/shared/inspringing.test.ts` eist dat ook, en
`mdx-inspringing.test.ts` pint het MDX-gedrag vast voor als een upgrade het
verandert.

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

## Bugfixes

Een bugfix gaat samen met een test die de bug vastpint, in dezelfde commit.
Tien van de twaalf eerdere fixes kwamen zonder test en van die klasse fouten
komt er anders altijd één terug. Kan de fout niet in node worden nagespeeld
(puur browser-gedrag), zeg dat dan in de commit en beschrijf hoe je 'm met de
hand hebt gecontroleerd.

## Schrijfstijl (alleen voor *-docs)
@org-handbook/WRITING_STYLE_GUIDE.md

## Didactisch kader (PRIMM, scaffolding, cognitive load)
@org-handbook/CLAUDE.md

## Skills voor goed schrijven
@org-handbook/WRITING_SKILLS.md
