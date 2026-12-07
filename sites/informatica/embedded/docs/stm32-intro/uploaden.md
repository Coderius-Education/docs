---
sidebar_position: 3
---

# 8.3 Code uploaden naar de STM32

Bij de Arduino was uploaden makkelijk: kabel erin, knop indrukken, klaar. Bij de Blue Pill zijn er meerdere manieren, want het bord heeft niet standaard een USB-programmer aan boord. Je kiest er één.

Twijfel je welke? Koop dan een goedkope **ST-Link**. Het scheelt veel frustratie, en je kunt er ook mee **debuggen** (stap voor stap door je code lopen), iets wat de Arduino IDE niet kan.

## Met een ST-Link

### Aansluiten

Een ST-Link is een klein USB-stickje dat je tussen je computer en de Blue Pill zet. Het is de betrouwbaarste en meest gebruikte manier. Je verbindt vier draadjes tussen de ST-Link en het bord:

| ST-Link | Blue Pill |
|:---:|:---:|
| `SWDIO` | `SWDIO` (DIO) |
| `SWCLK` | `SWCLK` (CLK) |
| `GND` | `GND` |
| `3.3V` | `3.3` |

### Uploaden

In je `platformio.ini` zet je:

```ini
upload_protocol = stlink
```

Daarna werkt **Upload** in PlatformIO precies zoals bij de Arduino. Lukt het uploaden niet, kijk dan bij [Upload mislukt](site:embedded/docs/er-gaat-iets-mis/upload-mislukt).

## Zonder ST-Link

Heb je geen ST-Link, dan zijn er nog twee manieren. Kies de manier die past bij wat je hebt.

<details>
<summary>Met een USB-naar-serieel-adapter</summary>

Heb je een **USB-naar-serieel-adapter** (een "FTDI"-tje)? Dan kun je via de ingebouwde bootloader uploaden. Hiervoor zet je **BOOT0 op 1**, drukt op reset, uploadt, en zet BOOT0 weer terug op 0.

```ini
upload_protocol = serial
```

Dit werkt, maar is omslachtiger omdat je telkens de jumper moet verzetten.

</details>

<details>
<summary>Via de USB-poort van de Blue Pill (DFU)</summary>

Sommige Blue Pills kun je rechtstreeks via de USB-poort programmeren met **DFU**, maar dat vereist soms een aangepaste bootloader. Voor beginners is de ST-Link de minste moeite.

</details>

Lukt het uploaden niet, kijk dan bij [Upload mislukt](site:embedded/docs/er-gaat-iets-mis/upload-mislukt).
