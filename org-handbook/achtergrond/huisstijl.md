# Huisstijl en kleuren van code

Achtergrond bij de root-`CLAUDE.md`: waarom een regel er is, wat er gemeten is en wat
eerder misging. De regels zelf staan daar.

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

## Tekst die te lezen is

Elke tekst haalt 4,5:1 op zijn achtergrond, in licht en in donker. In januari 2027
maten we dat met axe op 164 pagina's: ruim 1200 plekken haalden het niet. Het meeste
kwam van vier gewoonten, en voor elk staat er nu een kleur in `css/custom.css`:

| Wat je wilt | Gebruik | Niet | Waarom |
|---|---|---|---|
| grijze bijtekst | `--coderius-tekst-zacht` | `--ifm-color-emphasis-600` of lager | 3,6:1 en 2,0:1 in licht; die zijn voor randen |
| rode, groene, gele tekst | `--coderius-tekst-fout`, `-goed`, `-let-op` | `--ifm-color-danger` en co. | rood 3,7:1, geel 1,7:1; die zijn voor vlakken |
| tekst op de cursuskleur | `--coderius-on-primary` | `#fff`, `--ifm-color-white`, doorzichtig wit | de cursuskleur is in donker licht: 1,9:1 |
| de cursuskleur op een grijs vlak | `--coderius-primary-tekst` | `--ifm-color-primary` | 4,1:1 tot 4,4:1 (menu, kruimelpad, tabs van web) |

De eerste drie wisselen zelf met de stand, dus een tweede regel voor
`[data-theme="dark"]` is niet nodig. `packages/shared/kleuren-in-css.test.ts` leest
elke CSS-regel van alle sites en keurt de kolom Niet af, en een vaste kleur op een
vast vlak onder 4,5:1. Hij ziet niet op welk vlak een tekst staat als dat in een
andere regel vastligt. Kijk daarvoor in de browser, in licht en donker.

Drie regels gelden voor elke site. Een knop en een veld krijgen de letter van de
pagina: een browser geeft ze uit zichzelf Arial, en zo zag de helft van de knoppen
eruit. De regelhoogte blijft die van Arial (`line-height: 1.15`): de letter van de site is
hoger, en zonder die regel pasten in play twee schermen niet meer. Een link in lopende tekst is onderstreept: in donker scheelde hij maar 1,9:1
van de tekst eromheen. Dat geldt voor een link zonder eigen klasse, dus niet voor een
kaart of een knop. En tekst die alleen een schermlezer leest, krijgt de klasse
`coderius-alleen-lezer`; zestien onderdelen hadden daar een eigen kopie van.

Dezelfde test eist dat elke klasse van een CSS-module in de code staat. Let op een
klasse van een bibliotheek in zo'n module: `.cm-scroller` wordt bij de build hernoemd
en doet niets, `:global(.cm-scroller)` wel.

## Kleuren van code

Code heeft in licht en donker dezelfde vorm: een soort code (een getal,
`range`, een sleutelwoord) heeft in beide standen een kleur of in geen van
beide, en cursief is alleen commentaar. Licht was github en donker dracula, en
die kleurden niet hetzelfde: `range` was in donker paars en in licht zwart
(issue 223), `for`, `in` en `print` waren in donker cursief (issue 224), en
getallen in donker wit (158). De thema's staan in `packages/shared/prism-thema.js`
(de codeblokken van elke cursus en de editor van python-runner). Hun eigen kleuren
halen geen 4,5:1: commentaar stond in licht op 2,7:1 en in donker op 3,0:1, een getal
in licht op 2,6:1. `LEESBAAR` geeft zeven kleuren dezelfde tint op een helderheid die
dat wel haalt, ook op een gemarkeerde regel. De
CodeMirror-editors van play en robotica halen er hun lichte en donkere stijl
uit met `codeMirrorStijlen` (lijst `CODEMIRROR`), in plaats van de standaard
van CodeMirror in licht en oneDark in donker. `prism-thema.test.tsx` en
`codemirror-kleuren.test.ts` leggen de regel vast; een nieuw thema of een
nieuwe editor gaat langs dezelfde tests. De IDE (Monaco, `vs` en `vs-dark`) en
web (één donker thema) hadden het verschil niet. Hun regelnummers, commentaar en
attributen zijn wel bijgesteld (`monaco/themes.ts`, `EditorPane.tsx`).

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
