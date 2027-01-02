# Types, lint en afhankelijkheden

Achtergrond bij de root-`CLAUDE.md`: waarom een regel er is, wat er gemeten is en wat
eerder misging. De regels zelf staan daar.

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
in `pyodide.md`, en een PR van Dependabot kan de wheels niet committen. Monaco gaat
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
