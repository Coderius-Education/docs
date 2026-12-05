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
- Op avontuur heeft voorbeelden (Blender, C++, C#), geen links naar bronnen:
  die zoekt de leerling zelf, dat is wat op avontuur betekent.

## Project bekijken

`/project-bekijken` (leerling) en `/project-bekijken-docent` (docent) zijn de
algemene nakijker: zie De algemene nakijker in de root-`CLAUDE.md`. De config
staat in `src/checker/config.ts`. De docentpagina staat bewust niet in de
navbar; de docentenhandleiding linkt ernaar.
