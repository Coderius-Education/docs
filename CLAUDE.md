# Coderius — gedeelde instructies

Deze map bevat twee soorten repos:

- **`*-docs/`** — Docusaurus-leersites. Volg de schrijfstijl, het didactisch kader en de schrijfskills hieronder.
- **`play/`** — Python-bibliotheek. Library-conventies, géén docs-conventies; zie `play/CLAUDE.md`.

Elke repo heeft zijn eigen `CLAUDE.md` met uitsluitend project-specifieke aanvullingen (lesvolgorde, naam-prefixen, lab-framing, …). Die wordt automatisch bovenop deze gids geladen.

## Hoe deze gids in elkaar zit

Dit bestand laadt bij elke sessie, dus hier staan alleen de regels. Waarom een
regel er is, wat er gemeten is en wat eerder misging, staat in
`org-handbook/achtergrond/`. **Werk je aan een van deze onderwerpen, lees dan
eerst het bestand dat erbij hoort:**

| Je werkt aan | Lees |
|---|---|
| `build.yml`, `wijzigingen.js`, de vitest-config, het meetscript | `ci.md` |
| Pyodide of een wheel | `pyodide.md` |
| tsconfig, biome, een upgrade, een PR van Dependabot, de lockfile | `afhankelijkheden.md` |
| kleuren, logo's, de menubalk, de footer, een homepage, een codethema | `huisstijl.md` |
| `les-tabs.js`, `components/LesTabs`, een scherm dat niet past | `les-tabbladen.md` |
| de tabbladen van één cursus, of de vraag of iets al geprobeerd is | `les-tabbladen-per-cursus.md` |
| iconen van tabbladen, een puzzel, een docentenhandleiding | `werkvormen.md` |
| een uitleg met code die groeit, een gemarkeerde regel | `voorbeeld-in-stappen.md` |
| een gedeeld onderdeel, een oefenveld, een editor, de opslag ervan | `oefenvelden.md` |
| de Online Editor: play, zip, CS50 | `online-editor.md` |
| de Online Editor: FastAPI, links uit fullstack, scripts | `online-editor-fastapi.md` |
| leerdoelen, een nakijker, de PDF, begrippen | `leerdoelen.md` |

Een verwijzing als "zie de root-`CLAUDE.md`, Passen is niet genoeg" zoek je
eerst hier, en anders met `grep -rn "Passen is niet genoeg" org-handbook/achtergrond`.

**Een nieuwe afspraak** is hier één of twee zinnen: wat je doet of laat, en de
test die het bewaakt. Het verhaal erachter komt in het achtergrondbestand.
`packages/shared/claude-gids.test.ts` houdt dit bestand onder de 6000 woorden,
en eist dat elk achtergrondbestand in de tabel staat en elke verwijzing ergens
uitkomt.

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

CI doet alleen wat een wijziging raakt. De job `plan` (`scripts/wijzigingen.mjs`,
logica in `packages/shared/wijzigingen.js`) bepaalt welke sites gebouwd worden,
welke jobs draaien en welke lessen gemeten worden.

- **Een nieuwe runner, of een nieuw bestand dat een job leest**: zet het in
  `RUNNERS`, `PER_JOB` of `GLOBAAL` in `wijzigingen.js`, anders slaat CI het
  stil over. Hoort het bij het meetscript, zet het dan ook in `METER` van
  `build-hash.js`.
- **Globaal** (alles draait): de lockfile, de root-config, `build.yml`,
  `.github/actions/` en de registry. Een wijziging in `packages/shared` bouwt en
  meet elke cursus.
- **De verplichte check is `build`** (job `build-klaar`). Alleen `tekst` telt niet
  mee: een spel- of stijlfout houdt een merge niet tegen.
- **De job `schermen` meet elk scherm** met `meet-les-tabs.mjs --streng`: te lang op
  1280×720 of 1366×768, zijwaarts schuiven, de rij tabbladen op twee regels,
  afgesneden code, een editor met minder dan vijf regels, een dubbele id of een
  pagina die React opnieuw opbouwt is een fout. Een bewuste uitzondering staat met
  een reden in `scripts/meet-les-tabs-uitzonderingen.json`. Een build die al groen
  gemeten is, meet hij niet opnieuw.
- **Het meetscript bestaat uit delen** in `scripts/meet/`; wat in de pagina draait
  (`in-de-pagina.mjs`), kan niets van buiten zichzelf gebruiken. Het oordeel en het
  verslag hebben een test zonder browser (`meet-verslag.test.ts`).
- **Een onderdeel dat later op zijn scherm komt**, zet `data-status="laden"` tot het
  er is; een veld met Python is even hoog terwijl Python laadt en erna.
- **De job `test` draait in een PR `vitest related`**, en leest imports zonder mocks.
  Een test die `vi.` gebruikt of een DOM nodig heeft, draait apart; de andere delen
  een proces, dus zo'n test verandert geen global blijvend.
- **Een build is byte voor byte gelijk** aan de vorige als de bron gelijk is. Een
  plugin met `setGlobalData` in `allContentLoaded` legt zijn plek vast in
  `contentLoaded`.
- **De git-simulator volgt een vaste git** (`GIT_VERSIE`); ophogen is een bewuste stap.
- Een rode nachtelijke run opent zelf een issue, en sluit het bij een groene.

Lokaal naspelen: `node scripts/wijzigingen.mjs plan --base origin/main --uit changed.json`.

## Een les verhuizen

Een les die een ander adres krijgt (nieuwe map, nieuw nummer) laat oude links
van buiten de site (werkbladen, bladwijzers, zoekresultaten) op een 404
uitkomen. Geef de oude adressen mee als `omleidingen: [{ van, naar }]` aan
`createConfig`; `packages/shared/plugins/omleidingen.js` zet na de build op elk
oud adres een pagina die doorstuurt, en weigert een oud adres waar weer een
echte pagina staat. De python-cursus houdt de lijst bij in
`src/data/omleidingen.ts`, met een test die eist dat elk doel een les is.

## Pyodide

Elke site die Python in de browser draait (python, ctf, ide, algorithms, play),
serveert dezelfde Pyodide zelf onder `<baseUrl>pyodide/`: geen CDN, want
schoolnetwerken blokkeren die. De versie staat exact in de catalog. De runtime
staat niet in git; de wheels wel, in `static/pyodide/`, en die komen uit
`haal:wheels`. Een lader laadt altijd eerst `pyodide.js`: de service worker
bepaalt daaraan welke versie geldt, en geeft alleen bestanden door die kloppen
met hun sha256. Een upgrade is een procedure van vier stappen (`pyodide.md`).

## Types en lint

- **Ook gewone JavaScript gaat langs TypeScript**: een package of site met `.js` in
  `src` heeft een `tsconfig.js.json`, en losse scripts gaan met
  `pnpm typecheck:scripts`. Types schrijf je daar in JSDoc.
- Een ref of state die leeg begint, krijgt zijn type erbij:
  `useRef(/** @type {HTMLDivElement | null} */ (null))`.
- Een `.d.ts` die met de hand naast een `.js` staat, noemt precies wat die
  exporteert (`declaraties.test.ts`).
- Een parameter die er moet staan en niet gebruikt wordt, begint met `_`.
- De verbinding met een microcontroller staat op één plek,
  `packages/shared/micropython`, voor robotica en de Online Editor.

## Afhankelijkheden bijwerken

- Dependabot opent maandelijks een paar gegroepeerde PR's. Pyodide, Monaco,
  Blockly 13, SvelteKit 3, `@fontsource/*` 6 en elke grote versie van React,
  Docusaurus, TypeScript en biome gaan bewust niet mee (`dependabot.test.ts`). Een
  grote versie van een letter van de sites (`@fontsource-variable/*`) komt wel:
  vergelijk eerst de breedte van de tekens.
- **Laat pnpm de lockfile niet zomaar herschrijven.** `pnpm install --lockfile-only`
  van de repo haalt de regels met `libc` weg, en een oude `node_modules` geeft
  dubbele kopieën. Herbouwen doe je in een verse `git worktree`, met de commando's
  uit `afhankelijkheden.md`. Van React, Docusaurus, Blockly en `@codemirror/state`
  hoort er één versie te zijn (`lockfile.test.ts`).
- Groene CI zegt na een upgrade niet alles: bekijk in de preview een les met een
  oefenveld, een matplotlib-les van algorithms en een play-voorbeeld.
- Beveiligingsmeldingen los je op in de lockfile, niet met `overrides`.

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

- Kleuren, letters, logo's en deelplaatjes komen uit `packages/shared/huisstijl/` en
  worden gegenereerd (`scripts/genereer-huisstijl.mjs`,
  `scripts/genereer-deelplaatjes.mjs`). Stel ze niet per site in, pas gegenereerde
  bestanden niet aan, en zet geen `image` in de config van een site.
- Tekst op een primary-vlak is `var(--coderius-on-primary)`, niet `#fff`. Grijze tekst is
  `--coderius-tekst-zacht`, gekleurde `--coderius-tekst-fout`, `-goed` of `-let-op`: elke tekst
  haalt 4,5:1 (`kleuren-in-css.test.ts`).
- Een Infima-variabele overschrijven kan alleen op `:root:not(#\#):not(#\#)`. Een
  module-klasse die een maat van Infima overschrijft (`.hero`, `h2`, `p`) heeft
  dezelfde opgehoogde selector nodig.
- De menubalk past vanaf 997 pixels op één regel (`navbar-breedte.test.ts`); past een
  item er niet bij, zet de naslag dan samen onder Hulp.
- De homepage past met footer in één scherm vanaf 1280×720. Meet het in Chromium na
  een wijziging, in licht en donker.
- De footer is één regel. Zet er geen lijst lessen in.

## Kleuren van code

Code heeft in licht en donker dezelfde vorm: een soort code heeft in beide standen
een kleur of in geen van beide, en cursief is alleen commentaar. De thema's staan in
`packages/shared/prism-thema.js`, ook voor de CodeMirror-editors. Een gemarkeerde
regel heeft een tint en een balk links; een schermlezer ziet die niet, dus de tekst
zegt ook in woorden welke regel nieuw is. `prism-thema.test.tsx` en
`codemirror-kleuren.test.ts` bewaken dit.

## Les-tabbladen

Een leerling hoeft in een les niet te scrollen: elke `##` is een tabblad, elke `###`
een stap daarin, en een `####` begint geen nieuw scherm. Elke cursus van informatica
heeft het (vakdidactiek niet); `lesTabs: true` in `createConfig` zet het aan,
`les_tabs: false` in de front matter zet het voor één pagina uit. Hoe je een les
schrijft, staat in schrijfgids §2. De stap die het bij de build doet, is
`packages/shared/plugins/les-tabs.js`; de bron van een les verandert niet. Een
cursus omzetten is vijf stappen, niet alleen `lesTabs: true`: ze staan in
`les-tabbladen.md`.

- **Elk scherm past op 1280×720 en 1366×768, en staat op zichzelf.** Na een wijziging
  aan een les, een veld of de opmaak: bouw de site en draai
  `node scripts/meet-les-tabs.mjs <site> --les=<stuk van het pad> --klik --streng`.
  De vlag `--les` mag vaker; een stuk dat in geen enkel pad staat, is een fout.
- **Passen is niet genoeg.** Een editor van twee regels, een schema op een tiende van
  zijn grootte en een halfleeg scherm "passen" ook. Te lang: eerst splitsen, dan
  inkorten. Te leeg: schermen samenvoegen met een `####`.
- **Elk paneel blijft gemount en staat in de HTML van de build**; dicht is het
  `hidden`. Een veld dat opnieuw mount, raakt werk kwijt.
- **Geen `transform`, `filter`, `contain`, `overflow`, `z-index` of animatie op de
  wortel en de panelen**: dan valt een veld op Groter onder de navbar.
- **Een oefenveld past zich aan het scherm aan** (`useInLesTab`, `pasHoogte.ts`), is
  voor en na het oefenen even hoog, en laat minstens vijf regels code zien.
- **De tip en de oplossing** direct na een veld zet de build in het veld
  (`useLesHulp`). Met een tip of antwoord open blijft de code van de leerling staan.
- **Een regel code staat heel op één regel**; `pasCode.ts` maakt de letters kleiner tot
  80%. Wat dan niet past, schrijf je korter.
- **Met het toetsenbord kom je uit elk veld**: Esc en dan Tab.
- Ctrl+F vindt niets in een dicht tabblad: een pagina om in te zoeken krijgt
  `les_tabs: false`.

`les-tabs.test.ts` en `LesTabs.test.tsx` bewaken dit, `elk-scherm.test.ts` de regels voor elke
cursus, en een `schermen.test.ts` wat bij één cursus hoort. Een test leest de schermen van een
cursus met `leesCursus` (`packages/shared/testhulp/cursus.ts`).

### Werkvormen

Elk tabblad heeft een werkvorm (uitleg, voorspellen, aanpassen, zelf maken, …) met een
icoon, herkend aan zijn kop: `packages/shared/werkvormen/werkvormen.json`. Een puzzel
(`<Puzzel>`, onder `## Puzzel`) heeft één goede volgorde, en de opdracht zegt wat boven
wat hoort. De docentenhandleiding schrijft niet voor hoe iemand lesgeeft en is een
halve pagina (schrijfgids §15). Een bron noem je alleen als vakdidactiek hem uitlegt.

### Namen van tabbladen en stappen

Een naam zegt waar de leerling moet klikken: geen "Stap 2", geen "De basis", en geen
nummer in de kop van een stap. Een opdracht heeft een korte naam na de dubbele punt.
`packages/shared/tab-namen.test.ts` leest elke les zoals de build.

## Een voorbeeld in stappen

Waar een programma in de les groeit, groeit het voorbeeld mee in twee tot vier stappen;
waar niets groeit, dwing je het niet af. Wat nieuw is, is gemarkeerd
(```` ```python {2-3} ````, zonder spaties), en de zin erboven zegt het ook. De markering
rekent `packages/shared/nieuw-sinds.js` uit; een test per cursus vergelijkt hem, en die
van fullstack en Godot schrijft hem met `SCHRIJF_MARKERING=1`. Lees je codeblokken met
een regex, reken dan op tekst achter de fence: ```` ```python[^\n]*\n ````.

## Gedeelde onderdelen

- **Elk onderdeel in `packages/shared/components` of `theme` heeft een componenttest**, en
  **elk oefenveld een test die het opent en gebruikt zoals een leerling**
  (`componenten-getest.test.ts`, `velden-getest.test.ts`). Houd zo veel mogelijk echt:
  CodeMirror, xterm en de opslag; maak alleen Python en het voorbeeld na.
- Tests gebruiken de nagemaakte Docusaurus in `packages/shared/nep-docusaurus`;
  `vitest.config.ts` wijst `@docusaurus/Link` en co. naar één kopie.
- Een anker uit het adres lees je met `ankerVan`; of een link naar een andere cursus
  gaat, zegt `useAndereSite`.

## Een melding boven het veld bij een fout

Geeft het programma van een leerling een fout, dan staat boven het veld de regel, de
fout en links naar de uitleg van de cursus (`components/FoutMelding`). De links staan
niet in de HTML van de build, dus een test per cursus legt de lijst naast de pagina met
uitleg, in beide richtingen: een nieuwe soort fout op zo'n pagina hoort ook in de lijst.
Alleen een fout van de leerling geeft de melding, niet een netwerk dat Pyodide
tegenhoudt. Andere code in het veld haalt hem weg, typen niet.

## Wat elke editor doet

Er zijn vijf editors (de Python-editor, CodeMirror in web, play en robotica, Monaco in de
Online Editor). Ze laten de regel van een fout oplichten, hebben een knop Aa met
lettergrootte en sneltoetsen, en Ctrl+Enter draait de code. De balk boven de code blijft
één regel, ook in een smalle kolom: meet dat met `--klik`.

## Oefenvelden bewaren hun code

De velden van web, python en play bewaren in IndexedDB (`packages/shared/oefenveld`), en bij
vertrek ook als noodkopie in localStorage. **De naam van de database, het zaad, de sleutel
en de vorm van een regel liggen vast** (`opslag.test.ts`): verander je er een, dan is het
werk van elke leerling onvindbaar. Een andere startcode is een nieuw veld. Geef je een veld
opslag, zet zijn editor dan in `EDITOR_VAN_VELD`. Of een schrijfactie bij herladen aankomt,
ziet alleen een browser: speel het na.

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

## Python met play in de Online Editor

Een spel draait op de spelerpagina van play (`/play/speler`), in een zandbak zonder
`allow-same-origin`, en praat met de editor via postMessage. Beide kanten controleren de
herkomst. Een wijziging aan `engine.js` of `Speler/` raakt dus ook de IDE: bouw beide en
serveer ze onder één origin.

## Python met FastAPI in de Online Editor

Er is geen server: de editor draait `main.py` in Pyodide en geeft verzoeken aan de app zoals
uvicorn (`packages/editor/src/runners/fastapi/`). Dit is het onderdeel met de meeste
uitzonderingen; lees `online-editor-fastapi.md` voordat je er iets verandert, ook voor wat
er bewust niet werkt. Een link uit een les opent een project (`packages/shared/projectlink.js`);
zo'n link kan van iedereen komen, dus hij opent alleen een FastAPI-project en draait niets
vanzelf.

## Een project als zip in de Online Editor

Een project gaat eruit met Downloaden (.zip) en er weer in met Een .zip openen. Openen maakt
altijd een nieuw project, en de grenzen gelden vóór het uitpakken.

## CS50-projecten in de Online Editor

Tic-Tac-Toe, PageRank en Shopping zijn letterlijk de bestanden van CS50 (`static/cs50/`, op
één aanpassing na, CC BY-NC-SA). De oplossing van een project staat nergens. Hernoem je een
kaart in `templates.ts`, pas dan de lessen van algoritmes mee aan (`online-editor.test.ts`).

## Leerdoelen

- Een cursus heeft één bestand, `src/leerdoelen.json`: per concept één rij op één regel, met
  per niveau basis, gevorderd, expert of `null`. Hoe je een rij of niveau toevoegt:
  `packages/shared/leerdoelen/README.md`. Een fout in het bestand stopt de build.
- Noem op de sites alleen Niveau 1 tot en met 4, geen schoolsoort.
- **Een rij zonder herkenning in de nakijker, of andersom, is een fout.** Haal je een leerdoel
  weg, pas dan de nakijker van de cursus mee aan.
- Wat niet van de leerling is (een venv, een reservekopie, een bibliotheek, commentaar), telt
  de nakijker niet mee.
- **De PDF van de nakijker vraagt eerst waar hij moet komen.** Zet niets dat tijd kost tussen
  de klik en `bewaarPdf`.

## De algemene nakijker

Voor een vrij project (de meesterproef) telt `algemeneConfig` in `packages/checker` bestanden
en regels in plaats van concepten, en stelt hij geen cijfer voor. De pagina's voor leerling en
docent passen op één scherm (`compact`).

## Begrippen

Moeilijke woorden van een cursus staan in `src/begrippen.json`; de build zet bij het eerste
voorkomen op een pagina een kadertje met uitleg. `les` is een les die het begrip echt uitlegt,
en de uitleg klopt op elke plek waar het woord staat (`begrippen.test.ts`).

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
