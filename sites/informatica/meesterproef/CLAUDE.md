# Meesterproef — project-specifieke aanvullingen

De gedeelde schrijfstijl, het didactisch kader en de schrijfskills staan in de
root-`CLAUDE.md`. Hieronder alleen wat voor deze site anders is.

## Wat deze site is

Geen cursus met lessen, maar de uitleg van één opdracht: een eigen project aan
het eind van het vak Informatica (op de homepage: 5+, gevorderd). Een leerling
maakt twee keuzes, en die vormen de site:

- **leerdoel of maakdoel** (`docs/02-leerdoel-of-maakdoel.mdx`);
- **begeleid of op avontuur** (`docs/03-begeleid-of-avontuur.mdx`).

Samen geven ze vier soorten projecten (`<Soorten />` op de eerste pagina).
Er is geen PRIMM, geen oefenveld en geen cheatsheet: er valt hier geen code te
leren.

## Nergens scrollen

Geen pagina van deze site hoeft te scrollen, footer meegerekend, op 1280×720
en 1366×768 (de opdrachtgever, december 2026). Hoe dat per soort pagina
werkt:

- **De pagina's met uitleg** (`docs/`) hebben tabbladen (`lesTabs: true`):
  elke `##` is een scherm. CI meet ze in de job `schermen`. Een pagina die
  in haar geheel past, heeft geen `##` (Beoordeling, met een `####` voor het
  tweede deel). Er is geen `<Werkvormen />` in de docentenhandleiding: de
  pagina's zijn uitleg, geen lessen met onderdelen.
- **De cursussen bij begeleid** staan in één raster van kleine kaarten, elk
  met de soort project erboven. Per soort een eigen rij was 350 pixels te
  lang.
- **De homepage, de docentenhandleiding en de twee pagina's van Project
  checken** zijn geen docs: CI meet ze niet. Wie er tekst bij zet, bouwt de
  site en meet in Chromium dat
  `document.documentElement.scrollHeight <= window.innerHeight`. De
  docentenhandleiding heeft daarom geen inhoudsopgave rechts en korte
  punten.

Een pagina eindigt niet met een regel naar de volgende pagina: de knop
Volgende doet dat.

## Onderdelen

- `src/components/Kaarten`: `Kaarten` en `Kaart` (een kop, etiketten en een
  korte tekst), `Soorten` (de vier soorten) en `Cursussen`.
- `src/data/begeleid.ts`: welke cursussen bij een begeleid project horen, per
  soort project. Naam, omschrijving en adres komen uit de registry.
  `begeleid.test.ts` valt om als een nieuwe cursus van informatica er niet in
  staat, en ook niet met een reden in `NIET_BEGELEID`.
  Play, Linux en Capture The Flag zijn geen optie bij begeleid (een keuze van
  de opdrachtgever, december 2026): ze staan in `NIET_BEGELEID`, en de test
  eist dat geen pagina ze nog als voorbeeld noemt.
- Op avontuur heeft voorbeelden (Blender, C++, C#), geen links naar bronnen:
  die zoekt de leerling zelf, dat is wat op avontuur betekent.

## Beoordeling

`docs/05-beoordeling.mdx`. De meesterproef heeft geen eigen beoordelingsmodel
(de opdrachtgever, december 2026). Voor vier cursussen staat de basis vast:
Fullstack niveau 2 voor wat je bouwt en niveau 3 voor de veiligheid, Godot
niveau 4, Robotica niveau 4, Algoritmes niveau 1. Bij elk ander project (een andere cursus, of op
avontuur) neemt de leerling contact op met zijn docent; die kijkt welke
leerdoelen het meest op het project lijken, en overlegt als er geen op lijkt.
`begeleid.test.ts` pint de vier vast en eist dat elk genoemd niveau bestaat.
"Leerdoelen" van een cursus zijn iets anders dan het leerdoel of maakdoel van
een project: de pagina zegt dat zelf. Dat het afspreken vóór het begin
gebeurt, tegelijk met het plan, is een invulling van de schrijver.

## Project checken

`/project-checken` (leerling) en `/project-checken-docent` (docent) zijn de
algemene nakijker: zie De algemene nakijker in de root-`CLAUDE.md`. De config
staat in `src/checker/config.ts`. De docentpagina staat bewust niet in de
navbar; de docentenhandleiding linkt ernaar.

Beide pagina's passen op één scherm (1280×720), vóór en na het uploaden. De
docentpagina toont één onderdeel tegelijk (Beoordelingen, Project, Vragen,
Opmerkingen en PDF); de tekst erboven is één regel. Voor de leerling: de
tekst erboven is daarom één alinea, en de uitleg (`src/components/ProjectChecken`:
wat niet meetelt, en de map `screenshots`) staat er alleen tot de upload. Wie
er tekst bij zet, bouwt de site en meet opnieuw dat
`document.documentElement.scrollHeight <= window.innerHeight`, ook na een
upload.
