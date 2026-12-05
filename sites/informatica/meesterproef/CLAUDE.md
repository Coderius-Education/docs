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
leren. De site heeft daarom ook geen tabbladen (`lesTabs` staat uit).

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
(de opdrachtgever, december 2026): de docent neemt de leerdoelen van de cursus
die het meest op het project lijkt als basis, en overlegt met de leerling als
er geen op lijkt. De pagina linkt naar de leerdoelen van elke cursus bij
begeleid die ze heeft; `begeleid.test.ts` houdt die lijst gelijk aan de
cursussen met een `src/leerdoelen.json`. "Leerdoelen" van een cursus zijn iets
anders dan het leerdoel of maakdoel van een project: de pagina zegt dat zelf.
Dat het afspreken vóór het begin gebeurt, tegelijk met het plan, is een
invulling van de schrijver.

## Project checken

`/project-checken` (leerling) en `/project-checken-docent` (docent) zijn de
algemene nakijker: zie De algemene nakijker in de root-`CLAUDE.md`. De config
staat in `src/checker/config.ts`. De docentpagina staat bewust niet in de
navbar; de docentenhandleiding linkt ernaar.

De leerlingpagina past op één scherm (1280×720), vóór en na het uploaden. De
tekst erboven is daarom één alinea, en de uitleg (`src/components/ProjectChecken`:
wat niet meetelt, en de map `screenshots`) staat er alleen tot de upload. Wie
er tekst bij zet, bouwt de site en meet opnieuw dat
`document.documentElement.scrollHeight <= window.innerHeight`, ook na een
upload.
