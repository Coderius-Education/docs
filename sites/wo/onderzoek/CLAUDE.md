# Onderzoek (Docusaurus-site)

Nederlandstalig lesmateriaal over onderzoeksvaardigheden voor bovenbouw havo/vwo.
Hoort bij het vak wetenschapsoriëntatie en staat op https://wo.coderius.nl/onderzoek/
(registry: `packages/shared/sites.js`, id `onderzoek`). De oude GitHub Pages-site
(coderius-education.github.io/onderzoek) wordt vervangen door doorverwijzingen hierheen.

## Stijlregels

- **Geen emoji of emoticons** in inhoud, componenten of UI-teksten. Sobere
  typografische symbolen met functie (✓, ✗, ↻ in quiz en trainer) zijn wél toegestaan.
- Alles in het Nederlands, toegankelijk geschreven voor havo/vwo-leerlingen.
- "Een van de" zonder accenten (Taalunie-advies); accenten alleen bij echte klemtoon.
- Admonition-titels in bracket-syntax: `:::tip[Titel]` — de oude spatie-syntax
  (`:::tip Titel`) wordt door de `future.v4`-vlag niet meer geparsed.

## Structuur

- Conceptpagina's (één kernbegrip per pagina): definitiekader (`<Definitie>`), voorbeelden,
  valkuil-admonition, eventueel `<WelNiet>`, `<EchtGebeurd>` (beroemde casus) en `<Denker>`
  (kort kader van twee zinnen dat doorlinkt naar de eigen pagina van die denker; `linkUrl`
  is een absolute route zoals `/kennisleer/plato`, want relatieve .md-paden werken niet in
  component-props), afgesloten met "Hangt samen met".
- Verbandpagina's (titels als "… vs. …", "… samen", "… combineren"): openen met "Het verband
  in één zin" en bevatten de vergelijkingstabellen en `<Quiz>`-oefeningen. Een overzichtspagina
  van een heel mapje staat als eerste zichtbare item ín dat mapje (zie Onderzoek opzetten en
  Kennisleer), niet als onzichtbare `link` op de categorie.
- Werkvormen (`docs/werkvormen/`) zijn handouts: `<PrintKnop />` bovenaan, daaronder een
  `.alleen-print`-regel voor naam en klas, dan een uitklapbaar `<details className="docentblok">`
  (duur, groepsvorm, benodigdheden, beoordeling). De rest staat in de je-vorm, in genummerde
  stappen, met invulschema's in `<div className="invulschema">`. Print-hulpklassen staan in
  `src/css/custom.css`: `printbaar` (het enige blok dat op papier komt — staat er zo'n blok op
  een pagina, dan printen alleen dat blok, de titel en de `alleen-print`-regel), `alleen-print`
  (alleen op papier), `geen-print` (nooit op papier), `invulschema` (schrijfruimte in de
  laatste kolom), `invulschema-kort` (compacte variant: twee blokken passen op één A4),
  `invulschema-gelijk` (gelijke kolommen), `nieuwe-pagina` (begin dit blok op een nieuw vel) en `kaartjesvel`/`kaartje` (kaartjes om uit te knippen; schrijflijnen zijn randen, want browsers printen achtergronden standaard niet). De schrijfruimte staat
  in `--schrijfruimte`. Controleer na elke wijziging hoeveel A4 een werkblad beslaat. Een pagina zonder `printbaar`-blok print
  gewoon helemaal.
- Een werkvorm kan op één vel staan, voor- en achterkant van één A4
  (`werkvormen/wetenschapsfilosofie-op-een-vel.mdx`): twee blokken `printbaar invulschema
  werkblad-dicht`, het tweede met `nieuwe-pagina`. Elke stap heeft een korte uitleg, een kleine
  oefening en vakken "In jouw profielwerkstuk": elk begrip wordt aan het eigen onderzoek gekoppeld.
  `werkblad-dicht` zet de afdruk op 10 punt; de kolommen en de schrijfruimte regelen
  `uitlegtabel` (geen schrijfruimte), `invulschema-middel`, `invulschema-kort`, `ruim`, `wie-smal`
  en `eerste-smal` (zie `src/css/custom.css`). Na elke wijziging
  print je hem naar PDF (A4, marges van 1 cm) en kijk je of het nog precies twee bladzijden zijn:
  dat ziet geen test. Een doorloop als leerling (november 2026) vond dat de vakken uitgingen van
  een verklarend profielwerkstuk met een hypothese: een vak over het eigen werkstuk werkt voor elke
  functie en voor een ontwerp, of zegt tussen haakjes wat je dan invult. Wat alleen op het scherm
  staat (de aanwijzingen, Vastgelopen?), noemt het blad zelf op papier, met een regel
  `alleen-print`. Een uitspraak in een kolom "Van wie?" staat nergens anders op de pagina, en een
  omschrijving staat niet tussen aanhalingstekens als citaat (`structuur.test.ts`).
- `src/data/begrippen.js` is de enige bron voor definities: tooltips (`<B t="…"/>`),
  de termen-trainer en de termenlijst worden eruit gegenereerd. Nieuwe begrippen dáár toevoegen.
  Het hoofdstuk van een begrip volgt uit het eerste deel van zijn `url`; een nieuw hoofdstuk
  (nieuwe map in `docs/`) krijgt een regel in `src/data/hoofdstukken.js`, anders ontbreekt
  het in de trainer.
- Een pagina die een begrip of indeling uit een bron overneemt, heeft direct onder de
  H1 `<Bron id="…" hoofdstuk="…" over="…" />`, zonder eigen kop (die zou als eerste in de
  inhoudsopgave staan); `over` zegt wat er is overgenomen. De gegevens van de bron
  staan één keer in `src/data/bronnen.js`, en de docentenhandleiding verantwoordt dezelfde
  bron onder `## Bronnen`. Neem begrippen en indelingen over, nooit tekst, figuren of
  opdrachten: de site staat onder CC BY-NC, en die licentie kun je alleen geven op eigen
  werk. Twee bronnen: *Ik denk* (Le Coultre, 2007), hoofdstuk 4 Kennisleer voor
  `kennisleer/` en de denkers (niet Chomsky, wel Kant), hoofdstuk 5 Wetenschapsfilosofie voor
  het hoofdstuk `wetenschapsfilosofie/` (redeneervormen, falsificatie, descriptief en
  normatief, de empirisch-analytische methode, hermeneutiek, en Bacon, Popper en Dilthey),
  het inductieprobleem, intersubjectieve kennis en de eis van Popper in `vragen/hypothese`; en
  *Eureka!* (Wientjes & Veenhoven, 2023), hoofdstuk 2 Wat is goed onderzoek voor
  `spelregels/` (niet auteursrecht), plus de functies (`opzet/functies/`) en de typen
  (`typen/`). `src/data/bronnen.test.ts` houdt per pagina bij welke bron en welk
  hoofdstuk erbij hoort; een nieuwe pagina in die mappen moet daar ook in.
- **Een woord dat elders op de site al een andere betekenis heeft, krijgt die uitleg bij de eerste keer.**
  Een review van het hoofdstuk Wetenschapsfilosofie (november 2026) vond vier botsingen:
  *verklaren* is in de wetenschapsfilosofie een oorzaak of wet zoeken, bij de functies van
  onderzoek elke waaromvraag beantwoorden (een `:::note` op `verklaren-vs-begrijpen`, en de
  begrippen zeggen het); *bevestigen* kan volgens Popper niet, dus een hypothese "houdt stand";
  een hypothese komt uit een verklaring (abductie of literatuur) en is zelf de voorspelling die
  je met deductie afleidt, geen gok; en de soort gegevens (kwalitatief, kwantitatief) is een ander
  onderscheid dan de methode (verklaren, begrijpen). Waar filosofen het oneens zijn (rust
  wetenschap op inductie?), zegt de pagina wie wat vindt; een norm van Popper staat er als norm,
  niet als beschrijving. Een denker krijgt alleen wat van hem is: de vooroordelen als
  vertrekpunt van de hermeneutische cirkel zijn van Gadamer, het Socrates-syllogisme is een later
  schoolvoorbeeld in de vorm van Aristoteles. Geen test ziet dit; lees een nieuwe pagina naast de
  pagina's waar ze naar linkt.
- **Wat elke pagina hetzelfde zegt.** Een doorloop als leerling (november 2026) vond dat
  pagina's die elk klopten, elkaar tegenspraken. Houd daarom deze vast. *Valide*: je meet wat je
  wilt weten (de spelregel), niet "wat je hoopte". *Object en subject gescheiden*: de onderzoeker
  staat buiten wat hij onderzoekt; bij de hermeneutiek staat hij er niet buiten. *Deductie*: de
  conclusie is zeker als de redenering geldig is én de uitgangspunten waar zijn; een fout
  uitgangspunt maakt haar onzeker, niet altijd onwaar, en een hypothese volgt alleen zeker als
  ook je andere aannames kloppen. In de vijf stappen hoort de deductie bij stap 2 (de hypothese),
  niet nog eens bij stap 3. *Oorzaak* zie je volgens Hume niet; volgens Kant voegt je verstand
  hem toe. Of Popper het inductieprobleem oploste, is een meningsverschil, geen feit.
- `src/data/structuur.test.ts` eist dat elk begrip in `<B t="…"/>` bestaat (een onbekend id
  verschijnt stil als vette tekst), dat de url van elk begrip en elke interne `linkUrl` van een
  `<Denker>` een bestaande pagina is, en dat een verbandpagina (titel met "vs.", "naast elkaar"
  of "combineren") opent met "Het verband in één zin". Op een werkvorm met een kolom "Van wie?"
  staat elke uitspraak uit die kolom maar één keer op de pagina: anders verklapt het blad zelf
  van wie hij is.
- **Wetenschappelijk schrijven** (`docs/schrijven/`, november 2026): de opbouw van het
  profielwerkstuk in acht vaste onderdelen, in de volgorde van de opdrachtgever: titelpagina,
  inhoudsopgave, inleiding, achtergrond, methodologie, resultaten, discussie, conclusie (daarna
  literatuurlijst en bijlagen). De tabel op `opbouw.mdx` legt vast wat in elk onderdeel hoort en
  wat niet; de pagina per onderdeel heeft `## Wat hoort erin` en `## Wat hoort er niet in`, en
  mag niet van die tabel afwijken. De twee grenzen waar leerlingen het vaakst de mist in gaan,
  hebben een verbandpagina (resultaten vs. discussie, discussie vs. conclusie). `meer-experimenten`
  zegt hoe je meer experimenten ordent binnen methodologie en resultaten (zie hieronder), en
  `ontwerp-beschrijven` dezelfde onderdelen bij ontwerpgericht onderzoek. Geen doorlopend voorbeeld:
  elke pagina heeft eigen, korte voorbeelden uit verschillende vakken (keuze van de opdrachtgever).
  Een hypothese "houdt stand" of "wordt verworpen". APA volgt de zevende editie in het Nederlands
  (`verwijzen.md`). De werkvormen `welk-deel` (kaartjesvel in drie kolommen, `kaartjesvel-drie`,
  één A4) en `skelet-profielwerkstuk` (`ruimte-groot`, `ruimte-middel`, voor- en achterkant)
  horen erbij. `src/data/schrijven.test.ts` bewaakt de acht onderdelen in de tabel en hun
  pagina's, de vaste koppen, de sidebar en de quizantwoorden.
- **Wat het hoofdstuk Wetenschappelijk schrijven overal hetzelfde zegt.** Een review als leerling
  en als docent (november 2026) vond dat pagina's die elk klopten, elkaar tegenspraken over
  wat de tabel van `opbouw.mdx` niet noemde. Houd daarom deze vast, op elke pagina en werkvorm:
  - *Hypothese*: hoort bij een deelvraag (zie `vragen/hypothese`), niet bij de hoofdvraag; een
    werkstuk kan er meer hebben, of geen. De inleiding noemt hem bij zijn deelvraag; de
    discussie zegt per hypothese of hij standhoudt of wordt verworpen, "als je er een had".
  - *Uitval*: wie je benaderde en hoe (hoeveel vragenlijsten je uitdeelde) staat in de
    methodologie; hoeveel er echt meededen of terugkwamen, en welke gegevens je niet gebruikte
    en waarom, staat aan het begin van de resultaten. Wat er bij een meting misging en wat je
    toen deed, staat in de methodologie.
  - *Een deelvraag met literatuur* beantwoord je in de achtergrond, in een eigen paragraaf die
    eindigt met het antwoord. De resultaten volgen alleen de deelvragen met eigen gegevens; de
    conclusie beantwoordt elke deelvraag en verwijst voor zo'n deelvraag naar de achtergrond.
  - *Meer experimenten*: de acht onderdelen blijven hoofdstukken. Methodologie en resultaten
    hebben een paragraaf per experiment of deelvraag, met dezelfde nummering in beide; valt een
    experiment samen met een deelvraag, dan is de deelvraag de kop. Experimenten die op elkaar
    voortbouwen, staan in de volgorde waarin je ze deed; de methodologie van het tweede verwijst
    naar de uitkomst van het eerste in de resultaten.
  - *Ontwerp*: de eisen, elk met een norm (toetsbaar) en met waar hij vandaan komt, staan in
    een eigen paragraaf aan het begin van de methodologie; eigen gesprekken met gebruikers
    beschrijf je daar ook. De resultaten geven per eis de uitkomst naast de norm; of het ontwerp
    de eis haalt en wat dat betekent, staat in de discussie.
  - *Tijd*: wat jij deed en vond, staat in de verleden tijd, ook in de conclusie ("In deze groep
    scoorden …"); de tegenwoordige tijd is voor wat algemeen bekend is en voor je werkstuk zelf
    ("Hoofdstuk 3 beschrijft …"). Een algemene uitspraak in de conclusie alleen met voorbehoud.
  - *Aanbevelingen*: voor vervolgonderzoek en voor de praktijk ("de school zou …") in de
    discussie, een praktische aanbeveling apart van de uitkomsten en met de maatstaf erbij (zie
    `wetenschapsfilosofie/descriptief-vs-normatief`). Vraagt de school een paragraaf
    Aanbevelingen, dan komt die na de conclusie.
  - *De zandloper*: inleiding en achtergrond breed, methodologie en resultaten smal, de discussie
    weer breed; de conclusie is het korte antwoord daaronder.
  - *Bronnen*: "et al." bij drie of meer auteurs, op de hele site. Een bron in de discussie staat
    ook in de achtergrond. De methodologie noemt een bron alleen voor een methode of vragenlijst
    van een ander.
  - *Methodologie* is het hoofdstuk; "methode" is op de site de manier van gegevens verzamelen
    (enquête, interview, observatie, analyse van materiaal), en een experiment is een soort
    onderzoek, geen methode. Ook een paragraaf in een voorbeeld-inhoudsopgave heet Methodologie.
  - *Samenvatting*: een eigen pagina (`samenvatting.md`); hij staat vóór de inleiding en in de
    inhoudsopgave.
- Twee categorieën met hetzelfde label in de sidebar (Denkers bij Kennisleer en bij
  Wetenschapsfilosofie) krijgen elk een eigen `key`: anders geven ze dezelfde vertaalsleutel
  en stopt de build.
- Teksten van de zoekplugin staan in het Nederlands in `i18n/nl/code.json`.
- Kleuren, letters en het merk komen uit de gedeelde huisstijl (`createConfig`);
  `src/css/custom.css` bevat de handout- en printregels en de opmaak van tabellen op een
  telefoon (kleinere letters en afbreken binnen een woord: een tabel van vier kolommen
  tekst viel anders op 390 pixels buiten beeld), en wordt na de gedeelde CSS geladen.
- Componenten zijn globaal geregistreerd in `src/theme/MDXComponents.js`; geen imports nodig in docs.
- Verplaatste of hernoemde pagina's krijgen een omleiding in `src/data/omleidingen.js`
  (het gedeelde `omleidingen`-mechanisme van `createConfig`).
- Een interne route in een component-prop (`linkUrl`, `to`) is absoluut vanaf de
  site (`/kennisleer/plato`) en gaat altijd via `<Link>` of `useBaseUrl`, zodat
  de baseUrl `/onderzoek/` ervoor komt.

## Werkwijze

- `pnpm --filter @coderius/onderzoek build` moet slagen (`onBrokenLinks: 'throw'` vangt
  kapotte links); de algemene werkwijze van de monorepo staat in `../../../CLAUDE.md`.
