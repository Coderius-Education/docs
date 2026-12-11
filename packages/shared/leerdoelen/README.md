# Leerdoelen en Bloom

Elke cursus met leerdoelen heeft `src/leerdoelen.json`. Het is de tabel van de
docent uit het beoordelingsblad, en de enige bron voor:

- het overzicht `/leerdoelen`, met de uitleg van Bloom, een pagina
  `/leerdoelen/niveau-<n>` per niveau, en bij meer niveaus
  `/leerdoelen/vergelijken` (`../plugins/leerdoelen.js`,
  `../components/Leerdoelen/`);
- de nakijker (`leerdoelenNaarConfig` in `packages/checker`);
- coderius.nl: na de build staat het bestand als `<cursus>/leerdoelen.json`
  op de site.

## De niveaus

Elke cursus kent dezelfde vier niveaus (`niveaus.json`): Niveau 1 tot en met
Niveau 4. Een cursus zet in `niveaus` welke hij heeft, op volgorde; de naam komt
uit `niveaus.json`. Op de sites heten ze alleen Niveau 1 tot en met 4, zonder
schoolsoort.

## De vorm

```json
{
  "niveaus": ["1", "2", "3", "4"],
  "onderwerpen": [{ "id": "gdscript", "label": "GDScript" }],
  "concepten": [
    { "id": "gd-groups", "onderwerp": "gdscript", "concept": "groups", "1": "gevorderd", "2": "gevorderd", "3": "gevorderd", "4": "basis" }
  ]
}
```

- Elk niveau is een sleutel op de rij, met `basis`, `gevorderd` of `expert`.
  Elke rij heeft elk niveau van de cursus; een ontbrekend of onbekend niveau
  is een fout. Hoort een concept niet bij een niveau, zet dan `null`
  (`"3": null`): de pagina van dat niveau laat het weg, de vergelijking toont
  een streepje, en de nakijker telt het in die leerroute niet mee. Een rij met
  overal `null` is een fout.
- `les`: waar je het concept leert, als doc-id van de cursus
  (`"html-css/koppen-lijsten"`) of een lijst daarvan. De plugin zoekt bij het
  bouwen titel en adres op; een les die niet bestaat stopt de build. Op de
  pagina's staat onder het concept "Leer het in: …". Heeft de cursus meer
  docs-plugins met hetzelfde id (robotica heeft een `intro` in `lego_auto` en
  in `golfbot`), zet dan de plugin ervoor: `"lego_auto:intro"`; een kaal id
  dat in meer plugins staat, stopt de build.
- Andere velden die mogen: `bloom` (een denkvaardigheid uit `bloom.json`),
  `groep` (een kop in de nakijker) en `toelichting` (een zin op de pagina).
- De volgorde is die van het blad. Een rij blijft op één regel: `biome.json`
  formatteert `leerdoelen.json` niet (een rij werd te lang voor biome), en
  `leerdoelen.test.ts` eist het.

## Gevorderd in meer groepen

Bij een onderwerp met hoofdstukken als groepen is één gevorderd concept soms
te weinig voor gevorderd. Met `gevorderdInGroepen` vraag je per niveau en
onderwerp een gevorderd (of expert-)concept in minstens zoveel verschillende
groepen:

```json
"gevorderdInGroepen": { "2": { "play": 2 } }
```

Bij play niveau 2 is een startmenu alleen dan nog basis; een startmenu en
levels samen zijn gevorderd. Het aantal is minstens 2 en hoogstens het aantal
groepen met een gevorderd concept op dat niveau. Elke rij van dat onderwerp
heeft een `groep`, en het niveau heeft nog een ander onderwerp: met één
onderwerp vraagt het voorstel al gevorderd in élke groep. Anders stopt de
build. De pagina van het niveau noemt de groepen, en de nakijker zegt in zijn
voorstel in hoeveel groepen het gelukt is.

## Een niveau met een tentamen

Een niveau kan met een tentamen worden afgesloten in plaats van met een
project (Algoritmiek, niveau 2). Dan heeft het bestand een veld `tentamen`:

```json
"tentamen": {
  "niveau": "2",
  "vorm": "Niveau 2 sluit je af met een papieren tentamen. …",
  "bron": "/bronnen/toetsing-domein-b",
  "manieren": [
    { "id": "stellingen", "label": "Stellingen", "uitleg": "Je kunt stellingen beoordelen …", "vraagtype": "Type 4: stellingen over een algoritme", "lessen": ["stellingen"] }
  ],
  "onderwerpen": { "zoeken-en-sorteren": "Van deze zes algoritmes ken je alle manieren." }
}
```

- Op dat niveau is de waarde van een rij geen moeilijkheid maar een lijst
  manieren: `"2": ["begrijpen", "stellingen"]`. Een lege lijst betekent dat
  het concept zelf de vaardigheid is ("Dijkstra op papier uitwerken"); de
  pagina zet die rijen als lijst onder de tabel.
- `lessen` van een manier zijn lesnamen in de map van het concept: de map van
  zijn eerste `les` (`binair-zoeken/concept` geeft `binair-zoeken`). De plugin
  neemt de eerste naam die bestaat; `"bouwen/"` is de eerste les in die
  submap, op `sidebar_position`. Een manier zonder les stopt de build.
- `bron` is een pagina bij vakdidactiek (`/bronnen/<slug>`), met een tip in
  `tips.ts`; `leerdoelen.test.ts` eist dat beide bestaan.
- `les` mag ook een `site:`-link naar een andere cursus zijn
  (`"site:python/docs/data/10a-lijsten-basis"`). Die zoekt de plugin niet op;
  of hij bestaat, controleert de CI-job `cross-links`.
- Een rij die niet op het tentamen hoort, krijgt `null` op dat niveau
  (`"2": null`), zoals de projecten van niveau 1 bij Algoritmiek. Die rij staat
  dan niet op de pagina van het tentamen (`onderwerpenOpNiveau`), en een
  onderwerp met alleen zulke rijen ook niet.
- Een tentamen-niveau heeft geen moeilijkheden, dus geen kolom in de
  vergelijking en geen cijfer volgens Bloom. Heeft een cursus alleen zulke
  niveaus, dan staat de uitleg van Bloom niet op het overzicht.

## Een niveau met projecten

Op een niveau kunnen de onderwerpen projecten zijn (Algoritmiek, niveau 1: de
projecten van CS50 AI). Een deel maakt iedereen, en uit de rest kies je: een
aantal voor basis, en nog een aantal erbij voor gevorderd.

```json
"projecten": {
  "niveau": "1",
  "inleiding": "Op niveau 1 maak je projecten van CS50 AI. Shopping, Tic-Tac-Toe en PageRank kunnen in de Online Editor; Nim, Degrees en Traffic maak je op je eigen computer.",
  "hulp": "de lessen van de route machine learning (fase A tot en met F) en van de python-cursus",
  "route": "machine-learning",
  "basis": ["shopping", "tic-tac-toe"],
  "keuze": { "onderwerpen": ["project-pagerank", "nim", "degrees", "traffic"], "basis": 1, "gevorderd": 1, "dubbel": ["traffic"] },
  "start": { "shopping": "ml-afstand/04-klaar-voor-shopping/07-aan-de-slag-met-shopping" }
}
```

- `basis` en `keuze.onderwerpen` noemen onderwerpen: elk is één project, en
  zijn rijen zijn de concepten van dat project.
- `keuze.basis`: hoeveel keuzeprojecten je voor basis maakt, naast de
  projecten die iedereen maakt (0 als de keuze alleen voor gevorderd is).
  `keuze.gevorderd`: hoeveel je er voor gevorderd nog bij maakt. Een project
  in `dubbel` telt voor twee: bij één voor basis en één voor gevorderd heb je
  met zo'n project gevorderd.
- De moeilijkheid van een rij volgt het project: een rij van een project dat
  iedereen maakt is `basis`, een rij van een keuzeproject `gevorderd` (of
  `expert`), ook al maak je er één van voor basis: geen ervan is voor iedereen
  verplicht. Anders stopt de build.
- `hulp`: wat de leerling naar een project helpt, als deel van een zin (de
  pagina zet er een hoofdletter voor en een punt achter). `route`: de pagina
  met de weg naar de projecten (een doc-id; de plugin zoekt titel en adres
  op). Het overzicht en de pagina van het niveau zeggen in één vak
  (`ProjectenUitleg`) wat je maakt voor basis en voor gevorderd, waar je op
  beoordeeld wordt (de concepten van de projecten, met Python erbij) en dat
  de lessen de weg naar een project zijn en geen leerdoel op zich.
- `start`: per project de les waar je het project start (een doc-id, zoals
  `les`). De plugin zoekt titel en adres op; een les die niet bestaat stopt
  de build.
- De pagina van het niveau (`projectenOpNiveau`) toont blokken: eerst het
  onderwerp dat geen project is (Python, "Python waarop je beoordeeld
  wordt", met zijn concepten in kolommen), dan Basis met de projecten die
  iedereen maakt, dan Keuze met de projecten waaruit je kiest. De balk van
  een blok zegt de regel; elk project is een kaart met zijn concepten als
  lijst, een eigen adres (`#project-<id>`) en het label van zijn blok. Op
  zo'n niveau staat dus geen tabel, en het overzicht noemt de regel ("drie
  projecten voor basis, één project erbij voor gevorderd") in plaats van een
  telling van de rijen.
- Zo'n rij buiten de projecten zegt met `gebruiktIn` voor welke projecten je
  het concept nodig hebt: `"gebruiktIn": ["shopping", "nim"]`. Het veld is
  verplicht voor elke rij op dat niveau die bij geen project hoort, en noemt
  alleen projecten; anders stopt de build. De pagina zet het bij het concept
  ("Voor elk project", of "Voor Shopping en Nim"), en een kaart zegt wat dat
  project erbij heeft ("Wat voor elk project geldt, en ook: …"). Bij
  Algoritmiek staat een concept bij een project als de lessen van zijn fase
  het in vijf regels code of meer gebruiken; de test van de cursus telt dat
  na, zonder tekst en commentaar.
- De nakijker kent `projecten` niet: `moeilijkheidVoorstel` telt per onderwerp
  en weet niet hoeveel projecten gevorderd vraagt. Algoritmiek heeft geen
  nakijker. Krijgt een cursus met projecten er een, bouw die regel er dan bij.

## Een rij toevoegen

1. Een regel in `src/leerdoelen.json`, met een nieuwe `id`.
2. Heeft de cursus een nakijker, dan een herkenning voor die `id` in
   `src/checker/config.ts`. Zonder herkenning stopt de nakijker met een fout
   die de `id` noemt.
3. `pnpm test`: `packages/shared/leerdoelen.test.ts` controleert de vorm van
   elk bestand, de nakijker-test van de cursus de herkenning.

## Een niveau toevoegen aan een cursus

Het nummer in `niveaus` (op volgorde) en een sleutel op élke rij. De nakijker
krijgt het niveau vanzelf als leerroute ("Niveau 3"), en de
pagina's een kolom en een eigen route. Een vijfde niveau voor alle cursussen
is een regel in `niveaus.json`.

## Bloom en het cijfer

`bloom.json` is voor alle cursussen gelijk: de zes denkvaardigheden met
werkwoorden en voorbeelden, de moeilijkheden, de cijfertabel, het sjabloon,
de vuistregels en de bronnen. Een bron staat er alleen als vakdidactiek hem
uitlegt: `didactiek` is het pad van die pagina (`/bronnen/<slug>`), en de test
eist dat de pagina en de tip in `tips.ts` bestaan en dezelfde paper noemen. `index.js` rekent ermee:

- `cijferVoor(bloom, moeilijkheid)`: het cijfer uit de tabel. Expert telt als
  gevorderd (`cijferAls`) en heeft geen eigen kolom (`cijferKolommen`): expert
  dient vooral om te laten zien dat je meer kunt dan het lesmateriaal. De
  pagina van een niveau met expert (`heeftExpert`) en de uitleg bij de
  cijfertabel zeggen dat.
- `sjabloonZin(bloom, moeilijkheid)`: de zin voor op de beoordeling.
- `moeilijkheidVoorstel(perOnderwerp)`: het voorstel in de nakijker. Een
  onderwerp haalt een moeilijkheid met één concept van die moeilijkheid of
  hoger; hoe vaak telt niet. De moeilijkheid is gehaald als elk onderwerp met
  zulke concepten hem haalt.
