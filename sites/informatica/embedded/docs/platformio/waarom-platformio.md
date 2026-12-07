---
sidebar_position: 1
---

# 7.1 Waarom PlatformIO?

De Arduino IDE is perfect om te beginnen. Worden je projecten groter, of wil je een ander bord dan de Arduino (zoals straks de STM32), dan stap je over op **PlatformIO**.

## Waar de Arduino IDE tekortschiet

- **Eén soort bord.** De IDE is gebouwd rond Arduino-borden; een STM32 erbij krijgen is omslachtig.
- **Beperkte editor.** Weinig autoaanvulling en weinig overzicht in grote projecten.
- **Libraries handmatig.** Op een andere computer zoek je ze opnieuw bij elkaar.

#### Wat PlatformIO toevoegt

PlatformIO is een uitbreiding voor **VS Code**, een professionele code-editor. Het geeft je:

- **Veel borden** uit één omgeving: Arduino, STM32, ESP32 en honderden andere.
- **Eén instellingenbestand** (`platformio.ini`) dat bord, framework en libraries vastlegt: iedereen met dat bestand bouwt hetzelfde project.
- **Een echte editor** met autoaanvulling, foutmarkering en snel zoeken.
- **Automatisch libraries downloaden** op basis van je `platformio.ini`.

Je hoeft daarvoor niets nieuws te leren over de taal. Je schrijft nog steeds `setup()` en `loop()` met dezelfde functies. PlatformIO verandert alleen je **werkomgeving**, niet je code.
