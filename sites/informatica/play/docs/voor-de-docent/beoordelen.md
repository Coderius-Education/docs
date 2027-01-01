---
sidebar_position: 4
les_tabs: false
---

# Wat telt op welk niveau

Op [Leerdoelen](site:play/leerdoelen) staat per niveau op welke concepten je beoordeelt: Python en coderius-play, met een pagina per niveau en een vergelijking van de twee. Onder elk concept staat de les waarin het aan bod komt, en bij Python ook de les van de python-cursus. Deze pagina zegt hoe [Spel checken](site:play/spel-checken) die concepten telt.

## Niveau 1

- De hoofdstukken 1 tot en met 4 zijn de basis. `repeat_forever` hoort daar ook bij.
- Gevorderd zijn `distance_to()` en de fysica-instellingen, en daarnaast de timer, de database en een startmenu met iets van UI. Voor dat laatste is één element genoeg: een knop of bijvoorbeeld een schuifbalk.
- Expert zijn levels: instellingen per level in een lijst, een level opruimen met `remove()` en een functie die een level opbouwt.
- Het bestand `database.json` telt op dit niveau niet mee.

## Niveau 2

- Alles tot en met hoofdstuk 6 is de basis.
- Gevorderd zijn het startmenu, levels, een tweede module en een simpel spel in pygame-ce: een eigen venster met een game-loop.
- Voor gevorderd vraagt de nakijker een gevorderd concept uit twee van de hoofdstukken 7, 9 en 10, bijvoorbeeld een startmenu en levels. Een startmenu alleen is niet genoeg.
- Pymunk is expert.

## Wat niet meetelt

- Een `import pygame` alleen, ook niet als tweede module.
- Uitgezette code.
- Eén losse `remove()`, zoals in les 3.4. Een level opruimen telt pas als een lus vormen weghaalt, of als `remove()` in een functie staat die naar het level heet (`volgende_level()`) of in een `if` over het level (`if level == 2:`).
- Een functie als `game_over_scherm()`. Een functie die een level opbouwt, heeft `level` of `niveau` in haar naam.
- Geluid en video, op geen van beide niveaus.
- `clone()`, op geen van beide niveaus. Les 3.4 leert het wel.

## Van concepten naar een cijfer

In de nakijker kies je het niveau bij **Leerroute**. Een beoordeling die je bewaarde voordat play niveaus had, opent op niveau 1.

Kies onder **Cijfer** de denkvaardigheid die je zag. De moeilijkheid stelt de nakijker voor, en een klik legt hem vast. Het cijfer en de zin erbij komen in de PDF. De achtergrond staat onderaan [Leerdoelen](site:play/leerdoelen#bloom), bij Beoordelen met Bloom, en bij vakdidactiek in [Denkvaardigheden volgens Bloom](site:didactiek/bronnen/taxonomie-van-bloom).
