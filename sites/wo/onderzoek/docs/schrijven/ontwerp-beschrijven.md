---
title: Een ontwerp beschrijven
sidebar_position: 12
---

# Een ontwerp beschrijven

<Definitie gewoneTaal="dezelfde acht onderdelen, maar je verslag laat zien aan welke eisen je ontwerp moest voldoen, hoe je het maakte en wat de test per eis opleverde.">

Bij [ontwerpgericht onderzoek](site:onderzoek/typen/ontwerpgericht) heeft je profielwerkstuk dezelfde acht onderdelen als bij theoriegericht onderzoek. Wat bij toetsend onderzoek de hypothese doet, doen hier de **eisen**: elke eis heeft een norm die je kunt testen, en alles vanaf de methodologie verwijst ernaar, tot en met de conclusie.

</Definitie>

Het voorbeeld op deze pagina komt uit informatica en techniek. Je bouwt een meter die in een klaslokaal de hoeveelheid CO₂ meet en met een lampje laat zien wanneer het tijd is om een raam open te zetten. Je <B t="ontwerpvraag" tekst="ontwerpvraag"/>: *Hoe kan ik een CO₂-meter maken die een docent laat zien wanneer het lokaal gelucht moet worden?*

## Theoriegericht naast ontwerpgericht

| Onderdeel | Theoriegericht | Ontwerpgericht |
|---|---|---|
| Titelpagina en inhoudsopgave | Een titel die zegt wat je onderzocht | Een titel die zegt wat je maakte en voor wie |
| Inleiding | Aanleiding, hoofdvraag, deelvragen, met een hypothese bij een deelvraag die er een heeft | Het probleem, de doelgroep, de ontwerpvraag en de deelvragen |
| Achtergrond | Wat de literatuur zegt en waar je hypotheses vandaan komen | Bestaande oplossingen en wat de literatuur zegt, ook waar een eis op steunt |
| Methodologie | Wie of wat je onderzocht, hoe je ze benaderde en hoe je meet | Je eisen met hun norm en herkomst, hoe je van eisen naar ontwerp kwam, en hoe je het testte |
| Resultaten | Hoeveel er meededen, en je gegevens in tabellen en figuren | Het ontwerp zelf, en per eis de uitkomst naast de norm |
| Discussie | Wat je resultaten betekenen, of je hypotheses standhouden, en hoe zeker dat is | Of het ontwerp elke eis haalt, waarom wel of niet, en wat je zou verbeteren |
| Conclusie | Een antwoord op de deelvragen en de hoofdvraag | Een antwoord op de deelvragen en de ontwerpvraag: welk ontwerp, en welke eisen het haalde |

## Inleiding: probleem, doelgroep, ontwerpvraag

Begin bij het probleem, niet bij je oplossing. In een vol lokaal loopt de hoeveelheid CO₂ in een uur flink op, en niemand ruikt dat. De doelgroep noem je precies: docenten die lesgeven in een lokaal zonder mechanische ventilatie. Daarna volgen de ontwerpvraag en de deelvragen. Bij een ontwerp is dat bijna altijd het patroon van [deelvragen](site:onderzoek/vragen/deelvragen): welke oplossingen bestaan er al, aan welke eisen moet je ontwerp voldoen, en in hoeverre voldoet je <B t="prototype" tekst="prototype"/> daaraan?

## Achtergrond: wat anderen al uitzochten

De achtergrond bevat alleen wat anderen al uitzochten. Welke CO₂-meters zijn er te koop, wat kosten ze, en waarom hangen ze niet in elk lokaal? Wat zegt de literatuur over CO₂ en concentratie, en bij welke waarde wordt luchten aangeraden? Die waarde noem je hier met de bron erbij, in een eigen paragraaf. Een eis kan erop steunen, maar de eisen zelf staan in de methodologie. Wat jij in gesprekken met docenten hoorde, is ook niet van anderen: dat hoort bij je eigen onderzoek.

## Methodologie: eisen, ontwerpen en testen

De methodologie begint met een eigen paragraaf met je eisen. Daar beschrijf je ook de gesprekken waar eisen uit voortkwamen: met wie, met hoeveel mensen en hoe lang. Bijvoorbeeld: "Vooraf sprak ik drie docenten die lesgeven in een lokaal zonder ventilatie, elk twintig minuten, en de conrector, die over het budget gaat." Daarna volgen de eisen, genummerd:

| Eis | Norm | Herkomst |
|---|---|---|
| 1 Zichtbaar vanaf het bureau | De docent zegt na de les dat hij het lampje zag, in minstens 40 van de 45 lessen | Gesprekken met de drie docenten |
| 2 Op tijd | Het lampje springt op rood voordat een gekalibreerde meter 50 ppm boven de grenswaarde staat | De grenswaarde uit de achtergrond (2.2) |
| 3 Betaalbaar | De onderdelen kosten samen hooguit veertig euro | Gesprek met de conrector: de school wil er tien kopen |
| 4 Zonder ingrijpen | De meter werkt een hele schooldag zonder dat iemand hem aanraakt, op minstens 14 van de 15 dagen | Gesprekken met de drie docenten |

Een eis is toetsbaar, net als een hypothese. "Gebruiksvriendelijk" kun je niet testen. "Zichtbaar vanaf het bureau" wordt pas toetsbaar met een norm: hoe vaak moet de docent het lampje zien? Stel de eisen en de normen op voordat je gaat bouwen. Waarom je <B t="vooraf-opgestelde-eisen" tekst="eisen vooraf opstelt"/>, staat bij [ontwerpgericht onderzoek](site:onderzoek/typen/ontwerpgericht).

Na de eisen beschrijft de methodologie nog twee dingen.

**Hoe je van eisen naar ontwerp kwam.** Welke schetsen maakte je, welk eerste prototype bouwde je, wat liet een eerste test zien, en wat veranderde je daarna? Het belangrijkste zijn je keuzes met hun reden: "Ik koos een rood-groen lampje en geen schermpje met getallen, omdat de docenten zeiden dat ze tijdens de les niet op een getal letten (eis 1)." Schetsen en foto's van eerdere versies mogen in een bijlage.

**Hoe je testte.** Beschrijf de test zo dat een ander hem kan overdoen, en zeg per eis hoe je hem toetste. Je hangt drie meters een week op in de lokalen van de drie docenten en vraagt na elk van hun lessen of ze het lampje zagen. Elke meter houdt een logboek bij, en je vergelijkt zijn meting met een gekalibreerde meter van de sectie natuurkunde.

## Resultaten: het ontwerp en de tests

In de resultaten staat eerst het ontwerp zelf, zoals het nu is: een foto, een schakelschema, en waar nodig een stukje code. Daarna de testuitkomsten, eis voor eis, naast de norm:

| Eis | Norm | Uitkomst |
|---|---|---|
| 1 Zichtbaar vanaf het bureau | In minstens 40 van de 45 lessen gezien | In 41 van de 45 lessen gezien |
| 2 Op tijd | Rood vóór 50 ppm boven de grenswaarde | Rood bij gemiddeld 140 ppm boven de grenswaarde |
| 3 Betaalbaar | Hooguit veertig euro | 31 euro |
| 4 Zonder ingrijpen | Op minstens 14 van de 15 dagen | Op 14 van de 15 dagen |

Net als bij theoriegericht onderzoek oordeel je hier nog niet. Of het ontwerp een eis haalt en wat er misging met eis 2, bespreek je in de discussie.

## Discussie en conclusie

In de discussie zeg je per eis of het ontwerp hem haalt, en waarom wel of niet. Eis 1, 3 en 4 haalt het, eis 2 niet. Waarschuwde de meter te laat doordat de sensor afwijkt, of doordat hij naast het open raam hing? Hoe zeker ben je, met drie docenten in één week? En wat zou je in een volgende versie veranderen?

De conclusie beantwoordt de ontwerpvraag in een paar zinnen: welk ontwerp het werd, aan welke eisen het voldeed en aan welke niet. "De meter met een rood-groen lampje haalde drie van de vier eisen: hij was zichtbaar, betaalbaar en werkte zonder ingrijpen, maar waarschuwde te laat." Een eis die niet gehaald is, hoort daar ook bij. Een ontwerp dat drie van de vier eisen haalt, met een duidelijke reden voor de vierde, is een eerlijke uitkomst.

:::caution[Valkuil]
Eisen achteraf aanpassen. Het lampje reageert te laat, en in je verslag staat ineens "de meter geeft een globale indicatie", of de norm van eis 2 is opgeschoven naar 150 ppm boven de grenswaarde. Dan heb je niets getoetst. Laat je eisen en normen staan zoals je ze vooraf opschreef, en leg in de discussie uit waarom het ontwerp er een niet haalt.
:::

<WelNiet
  wel="‘Ik koos een rood-groen lampje en geen schermpje, omdat de drie docenten zeiden dat ze tijdens de les niet op een getal letten (eis 1).’ Een keuze met een reden en een eis; of het werkte, lees je in de resultaten."
  niet="‘Eerst heb ik een schermpje geprobeerd, toen een lampje, en dat werkte veel beter.’ Zonder eis, zonder reden en zonder test is het een dagboek."
/>

## Hangt samen met

- [Ontwerpgericht onderzoek](site:onderzoek/typen/ontwerpgericht): wat een ontwerponderzoek is en waarom je eisen vooraf opstelt
- [Theoriegericht vs. ontwerpgericht](site:onderzoek/typen/theorie-vs-ontwerp): de twee typen naast elkaar
- [Deelvragen](site:onderzoek/vragen/deelvragen): het vaste patroon van deelvragen bij een ontwerpvraag
- [Beschrijvend-evaluerend onderzoek](site:onderzoek/opzet/functies/beschrijvend-evaluerend): de functie achter het toetsen aan eisen
- [De opbouw van je profielwerkstuk](site:onderzoek/schrijven/opbouw): de acht onderdelen bij theoriegericht onderzoek
