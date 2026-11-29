---
title: Een ontwerp beschrijven
sidebar_position: 12
---

# Een ontwerp beschrijven

<Definitie gewoneTaal="dezelfde acht onderdelen, maar je verslag laat zien hoe je van eisen naar een ontwerp kwam en of het ontwerp die eisen haalt.">

Bij [ontwerpgericht onderzoek](site:onderzoek/typen/ontwerpgericht) heeft je profielwerkstuk dezelfde acht onderdelen als bij theoriegericht onderzoek. Wat bij toetsend onderzoek de hypothese doet, doen hier de <B t="vooraf-opgestelde-eisen" tekst="eisen"/>: alles na de achtergrond verwijst ernaar, tot en met de conclusie.

</Definitie>

Het voorbeeld op deze pagina komt uit informatica en techniek. Je bouwt een meter die in een klaslokaal de hoeveelheid CO₂ meet en met een lampje laat zien wanneer het tijd is om een raam open te zetten. Je <B t="ontwerpvraag" tekst="ontwerpvraag"/>: *Hoe kan ik een CO₂-meter maken die een docent laat zien wanneer het lokaal gelucht moet worden?*

## Theoriegericht naast ontwerpgericht

| Onderdeel | Theoriegericht | Ontwerpgericht |
|---|---|---|
| Titelpagina en inhoudsopgave | Een titel die zegt wat je onderzocht | Een titel die zegt wat je maakte en voor wie |
| Inleiding | Aanleiding, hoofdvraag, deelvragen, eventueel een hypothese | Het probleem, de doelgroep, de ontwerpvraag en de deelvragen |
| Achtergrond | Wat de literatuur zegt en waar je hypothese vandaan komt | Bestaande oplossingen, wat de literatuur zegt, en je eisen |
| Methodologie | Wie of wat je onderzocht en hoe je meet | Hoe je van eisen naar ontwerp kwam, en hoe je het testte |
| Resultaten | Je gegevens in tabellen en figuren | Het ontwerp zelf, en de testuitkomsten per eis |
| Discussie | Wat je resultaten betekenen, en hoe zeker dat is | Of het ontwerp de eisen haalt, waarom wel of niet, en wat je zou verbeteren |
| Conclusie | Een antwoord op de deelvragen en de hoofdvraag | Een antwoord op de deelvragen en de ontwerpvraag |

## Inleiding: probleem, doelgroep, ontwerpvraag

Begin bij het probleem, niet bij je oplossing. In een vol lokaal loopt de hoeveelheid CO₂ in een uur flink op, en niemand ruikt dat. De doelgroep noem je precies: docenten die lesgeven in een lokaal zonder mechanische ventilatie. Daarna volgen de ontwerpvraag en de deelvragen. Bij een ontwerp is dat bijna altijd het patroon van [deelvragen](site:onderzoek/vragen/deelvragen): wat is het probleem en voor wie, welke oplossingen bestaan er al, aan welke eisen moet je ontwerp voldoen, en in hoeverre voldoet je <B t="prototype" tekst="prototype"/> daaraan?

## Achtergrond: bestaande oplossingen en je eisen

De achtergrond laat zien wat er al is. Welke CO₂-meters zijn er te koop, wat kosten ze, en waarom hangen ze niet in elk lokaal? Wat zegt de literatuur over CO₂ en concentratie, en bij welke waarde wordt luchten aangeraden?

Aan het eind van de achtergrond staan je eisen, genummerd, elk met waar hij vandaan komt:

1. Een docent ziet vanaf zijn bureau in één oogopslag of hij moet luchten (uit gesprekken met drie docenten).
2. De meter waarschuwt bij de grenswaarde uit de literatuur (zie 2.2).
3. De onderdelen kosten samen minder dan veertig euro (zodat de school er tien kan kopen).
4. De meter werkt een hele schooldag zonder dat iemand hem aanraakt.

Een eis is toetsbaar, net als een hypothese. "Gebruiksvriendelijk" kun je niet testen; "een docent ziet vanaf zijn bureau of hij moet luchten" wel. Stel de eisen op voordat je gaat bouwen. Hoe je eisen opstelt en waarom dat vooraf moet, staat bij [ontwerpgericht onderzoek](site:onderzoek/typen/ontwerpgericht).

## Methodologie: hoe je ontwierp en testte

De methodologie beschrijft twee dingen.

**Hoe je van eisen naar ontwerp kwam.** Welke schetsen maakte je, welk eerste prototype bouwde je, wat liet een eerste test zien, en wat veranderde je daarna? Het belangrijkste zijn je keuzes met hun reden: "Ik koos een rood-groen lampje en geen schermpje met getallen, omdat de docenten zeiden dat ze tijdens de les niet op een getal letten (eis 1)." Schetsen en foto's van eerdere versies mogen in een bijlage.

**Hoe je testte.** Beschrijf de test zo dat een ander hem kan overdoen, en zeg per eis hoe je hem toetste. Je hangt de meter een week op in drie lokalen, vraagt de docenten na elke les of ze het lampje zagen, en vergelijkt de meting met een gekalibreerde meter van de sectie natuurkunde.

## Resultaten: het ontwerp en de tests

In de resultaten staat eerst het ontwerp zelf, zoals het nu is: een foto, een schakelschema, en waar nodig een stukje code. Daarna de testuitkomsten, eis voor eis:

| Eis | Test | Uitkomst |
|---|---|---|
| 1 Zichtbaar vanaf het bureau | Na elke les gevraagd, 3 docenten, 5 dagen | In 41 van de 45 lessen gezien |
| 2 Waarschuwt bij de grenswaarde | Vergeleken met de meter van natuurkunde | Waarschuwde gemiddeld 140 ppm te laat |
| 3 Minder dan veertig euro | Bonnetjes opgeteld | 31 euro |
| 4 Een dag zonder ingrijpen | Logboek van de meter | In 14 van de 15 dagen gelukt |

Net als bij theoriegericht onderzoek leg je hier nog niets uit: wat er misging met eis 2, bespreek je in de discussie.

## Discussie en conclusie

In de discussie beoordeel je per eis of het ontwerp hem haalt, en waarom wel of niet. Waarschuwde de meter te laat doordat de sensor afwijkt, of doordat hij naast het open raam hing? Hoe zeker ben je, met drie docenten in één week? En wat zou je in een volgende versie veranderen?

De conclusie beantwoordt de ontwerpvraag in een paar zinnen: welk ontwerp het werd, aan welke eisen het voldoet en aan welke niet. Een eis die niet gehaald is, hoort daar ook bij. Een ontwerp dat drie van de vier eisen haalt, met een duidelijke reden voor de vierde, is een eerlijke uitkomst.

:::caution[Valkuil]
De fout die het vaakst voorkomt, is de eisen achteraf aanpassen. Het lampje reageert te laat, en in je verslag staat ineens "de meter geeft een globale indicatie". Dan heb je niets getoetst. Laat je eisen staan zoals je ze vooraf opschreef, en leg in de discussie uit waarom het ontwerp er een niet haalt.
:::

<WelNiet
  wel="‘Ik koos een rood-groen lampje omdat docenten tijdens de les niet op getallen letten (eis 1). In de test zagen ze het in 41 van de 45 lessen.’"
  niet="‘Eerst heb ik een schermpje geprobeerd, toen een lampje, en dat werkte veel beter.’ Zonder eis, zonder reden en zonder test is het een dagboek."
/>

## Hangt samen met

- [Ontwerpgericht onderzoek](site:onderzoek/typen/ontwerpgericht): wat een ontwerponderzoek is en waarom je eisen vooraf opstelt
- [Theoriegericht vs. ontwerpgericht](site:onderzoek/typen/theorie-vs-ontwerp): de twee typen naast elkaar
- [Deelvragen](site:onderzoek/vragen/deelvragen): het vaste patroon van deelvragen bij een ontwerpvraag
- [Beschrijvend-evaluerend onderzoek](site:onderzoek/opzet/functies/beschrijvend-evaluerend): de functie achter het toetsen aan eisen
- [De opbouw van je profielwerkstuk](site:onderzoek/schrijven/opbouw): de acht onderdelen bij theoriegericht onderzoek
