---
les_tabs: false
sidebar_position: 2
---

# Didactiek

De cursus bouwt de moeilijkheid stap voor stap op. De werkvormen van de lessen, met de literatuur waarop ze steunen, staan in de [Docentenhandleiding](site:embedded/docenten).

## De leerlijn

De hoofdstukken lopen op in twee dimensies tegelijk: van eenvoudig naar complex, en van een beschermde omgeving (Arduino IDE, simulator) naar een professionele (PlatformIO, echte STM32).

1. **Introductie en Arduino IDE (1–2)**: wat embedded is, en de eerste blink.
2. **IO (3–6)**: digitaal, analoog, serieel, timing en sensoren. Hier ligt de kern van de basisvaardigheden.
3. **PlatformIO (7)**: overstap naar een echte werkomgeving, met dezelfde code.
4. **STM32 (8–10)**: een sneller bord met meer geheugen, met IO en interfaces, in C met de HAL van ST (geen Arduino-framework).
5. **Onder de motorkap (11)**: verdieping met registers. Geen les na hoofdstuk 11 bouwt erop voort.

## Hoe een les is opgebouwd

Een les is één onderwerp, verdeeld in tabbladen. Niet elke les heeft elk onderdeel:

- **Voorspellen**: in drie lessen (2.2, 6.1 en 11.2) voorspelt de leerling eerst wat een programma doet; het antwoord zit in een uitklapblok.
- **Uitleg met code**: een sketch of een stuk HAL-code, en wat het doet. In de Arduino-hoofdstukken staat er een simulator van Wokwi bij.
- **Controlevragen**: zes lessen hebben er een. De vraag staat open, het antwoord in een uitklapblok.
- **Opdrachten**: zeven lessen hebben opdrachten, genummerd als `H.S.letter`. Elke opdracht heeft een tip en een oplossing, allebei dicht.

## Toetsing

De projectideeën in [Jouw project](site:embedded/docs/category/jouw-project) lenen zich voor een eindopdracht: ze vragen om combineren, debuggen en zelfstandig opzoeken, vaardigheden die de losse opdrachten niet toetsen.
