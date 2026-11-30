---
sidebar_position: 2
---

# Klikspelletje

Een compleet ander genre dan pong: een spel waarbij de gebruiker zo snel mogelijk op een bal moet klikken.

## Stap 1: Bal die verspringt

#### De bal

Maak een cirkel die als doelwit dient. Kies zelf een kleur en grootte.

<details>
<summary>Klik hier voor een tip.</summary>

Gebruik `play.new_circle()` met een `radius` en `color` naar keuze.

</details>

#### De bal laten verspringen

De bal moet elke seconde naar een willekeurige plek op het scherm springen. Hiervoor heb je twee dingen nodig:
- `play.random_number()` om willekeurige getallen te maken (of `play.random_position()` voor een willekeurige positie op het scherm)
- `async` en `await play.timer()` om te wachten (zie [5.2 Wachten met async en await](site:play/docs/tijd/async))

<details>
<summary>Klik hier voor een tip.</summary>

Gebruik `@play.repeat_forever` met een `async` functie. Met `play.random_number(-400, 400)` krijg je een willekeurig getal voor de x-positie.

</details>

## Stap 2: Score en afstellen

#### Score bijhouden

Gebruik `@bal.when_clicked` om te detecteren of de speler op de bal klikt. Houd een score bij en toon die op het scherm.

<details>
<summary>Klik hier voor een tip.</summary>

Je hebt `global` nodig om de score binnen een functie te veranderen. Kijk bij [4.5 Een score bijhouden](site:play/docs/gebeurtenissen/score_bijhouden) als je niet meer weet hoe dat werkt.

</details>

#### Testen en afstellen

Draai je spel en stel de snelheid af. Verspringt de bal te snel of te langzaam? Pas de timer aan. Is de bal te groot of te klein? Pas de radius aan.

:::tip
Als je `hide()` gebruikt om een bal te verbergen, onthoud dan dat **de fysica ook op pauze gaat**. Een verborgen bal kan niet geraakt worden. Gebruik `show()` om de bal weer zichtbaar én klikbaar te maken.
:::

:::tip
Ben je klaar, of wil je weten hoe ver je bent? Upload je project bij [Spel checken](site:play/spel-checken) en zie welke onderdelen van de cursus erin zitten.
:::

## Mogelijke uitbreidingen
- **Timer**: voeg een aftellende timer toe. Hoeveel punten haal je in 30 seconden?
- **Sneller worden**: laat de bal steeds sneller verspringen naarmate je meer punten hebt.
- **Kleiner worden**: maak de bal kleiner bij elke klik, zodat het steeds moeilijker wordt.
- **Meerdere ballen**: voeg extra ballen toe die ook punten opleveren.
- **Foute ballen**: voeg rode ballen toe die punten aftrekken als je erop klikt.
- **High score opslaan**: gebruik de [database](site:play/docs/database/basis) om de hoogste score te bewaren.
- **Geluidssignaal**: verander de kleur van de bal als je erop klikt, zodat je feedback krijgt.
- **Levels**: na elke 10 punten wordt het spel moeilijker (sneller, kleinere bal, meer foute ballen). Hoofdstuk [9.1 Levels met andere instellingen](site:play/docs/levels/instellingen) laat zien hoe je die getallen per level in een lijst zet.
- **Combo-systeem**: geef extra punten als je meerdere keren snel achter elkaar klikt.
