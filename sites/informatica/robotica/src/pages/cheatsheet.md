---
title: Robotica Cheatsheet
description: De code voor de sensoren en actuatoren van je robot op één pagina, met een zoeker die ook in de code zoekt.
# De knoppen per hoofdstuk van de zoeker doen al wat de inhoudsopgave deed.
hide_table_of_contents: true
---

# Robotica Cheatsheet

De code voor je robot op één pagina. Zoek met het veld hieronder: het zoekt ook in de code. Of kies een onderwerp en klik een vraag aan.

<NaslagZoeker soort="cheatsheet" voorbeeld="Zoek, bijvoorbeeld motor of TOF" />

## Bezette pinnen

<details>
<summary>Welke pinnen gebruikt I2C? (A4, A5)</summary>

:::danger[Let op: A4 en A5 zijn bezet bij gebruik van een multiplexer.]

Pinnen **A4** en **A5** worden gebruikt voor **I2C communicatie** (SDA en SCL). Als je een multiplexer, TOF-sensor of OLED-scherm gebruikt, zijn deze pinnen al bezet. Sluit hier **geen** IR-sensoren op aan. Gebruik alleen **A0, A1, A2, A3, A6, A7** voor IR-sensoren. In je code heten ze `sda_gpio_pin="SDA"` en `scl_gpio_pin="SCL"`: schrijf daar niet `"A4"`, want die naam loopt via de wifi-chip ([SDA en SCL](site:robotica/docs/onderdelen/oled-scherm#sda-scl)).

:::

</details>

<details>
<summary>Welke pinnen gebruikt het motor shield? (D2, D3, D4, D11)</summary>

:::danger[Let op: D2, D3, D4 en D11 zijn bezet bij gebruik van het motor shield.]

Pinnen **D2**, **D3**, **D4** en **D11** worden door het motor shield gebruikt om de motoren aan te sturen: per motor een richtingspin en een snelheidspin, zoals je ze aan `DCMotors` meegeeft ([De vier pinnen](site:robotica/docs/onderdelen/dc-motor#pinnen)). Sluit hier **geen** andere sensoren of actuatoren op aan.

:::

</details>

## IR-Sensor (Analoog)

<details>
<summary>Hoe lees ik een IR-sensor uit? (AnalogIR)</summary>

```python
from leaphymicropython.sensors.linesensor import AnalogIR

a0 = AnalogIR("A0", 2500)  # Pin A0, threshold 2500
waarde = a0.get_analog_value()  # Geeft 0-65535
kleur = a0.black_or_white()     # Geeft "black" of "white"
```
</details>

## DC Motoren

<details>
<summary>Welke motor is A en welke is B? (test)</summary>

```python
from leaphymicropython.actuators.dcmotor import DCMotors

motoren = DCMotors(
    dir_pin_motor_a="D2",
    pwm_pin_motor_a="D3",
    dir_pin_motor_b="D4",
    pwm_pin_motor_b="D11",
)
motor_a = motoren.motor_a
motor_b = motoren.motor_b

motor_a.test()  # Motor A gaat kort vooruit en achteruit
motor_b.test()  # Motor B gaat kort vooruit en achteruit
```
</details>

<details>
<summary>Hoe rijd ik vooruit? (forward)</summary>

```python
# Snelheid tussen 0-255
motor_a.forward(200)
motor_b.forward(200)
```
</details>

<details>
<summary>Hoe rijd ik achteruit? (backward)</summary>

```python
motor_a.backward(200)
motor_b.backward(200)
```
</details>

<details>
<summary>Hoe stop ik de motoren? (stop)</summary>

```python
motor_a.stop()
motor_b.stop()
```
</details>

<details>
<summary>Hoe zet ik de motoren helemaal uit?</summary>

Gebruik de zwarte schakelaar op het motor shield om de motoren volledig uit te schakelen. Dit voorkomt dat de motoren onverwacht gaan draaien tijdens het programmeren.
</details>

## TOF-Sensor (Time of Flight)

<details>
<summary>Hoe meet ik een afstand? (TimeOfFlight)</summary>

```python
from leaphymicropython.sensors.tof import TimeOfFlight

tof = TimeOfFlight(sda_gpio_pin="SDA", scl_gpio_pin="SCL")
afstand = tof.get_distance()  # In millimeters (betrouwbaar ~5-200 cm)

print(afstand)  # Bijvoorbeeld: 234 (= 23,4 cm)
```
</details>

<details>
<summary>Hoe gebruik ik twee TOF-sensoren op de multiplexer? (channel)</summary>

```python
from leaphymicropython.sensors.tof import TimeOfFlight

tof_1 = TimeOfFlight(
    channel=0,
    sda_gpio_pin="SDA", scl_gpio_pin="SCL",
)
tof_2 = TimeOfFlight(
    channel=1,
    sda_gpio_pin="SDA", scl_gpio_pin="SCL",
)

afstand_1 = tof_1.get_distance()
afstand_2 = tof_2.get_distance()
```
</details>

<details>
<summary>Hoe gebruik ik alleen geldige metingen? (if afstand > 8090)</summary>

`get_distance()` geeft altijd een getal terug. **Alles boven 8090 is geen echte afstand.**

```python
afstand = tof.get_distance()

if afstand > 8090:
    print("geen geldige meting")
else:
    print(afstand)  # echte afstand in mm
```
</details>

<details>
<summary>Wat betekent het getal van de TOF-sensor? (get_distance)</summary>

| Waarde | Betekenis |
|---|---|
| `0` – ~`8090` | Geldige afstand in millimeters |
| `8191` | Geen geldig object: te ver, niets ervoor, of te dichtbij (< ~5 cm) |
| `9000 + errno` (bijv. `9110`) | I2C-/communicatiefout (losse SDA/SCL-draad, sensor niet gevonden, verkeerd channel). Foutcode = waarde − 9000 |
| `9999` | Onbekende fout |

De volgende `get_distance()` probeert na een fout vanzelf opnieuw te verbinden.
</details>

## OLED-Scherm (SH1106 128x64)

<details>
<summary>Hoe zet ik tekst op het scherm? (text, show)</summary>

```python
from leaphymicropython.actuators.oled_screen import OLEDSH1106

oled = OLEDSH1106(
    width=128, height=64, channel=7,
    sda_gpio_pin="SDA", scl_gpio_pin="SCL",
)

# Tekst tonen
oled.fill("white")
oled.text('Hallo!', x=0, y=0)
oled.show()  # Vergeet deze niet!

# Scherm wissen
oled.fill("black")
oled.show()
```
</details>

<details>
<summary>Hoe zet ik een sensorwaarde op het scherm? (f-string)</summary>

```python
# Zet getallen in een f-string
afstand = 123
oled.fill("white")
oled.text(f'Afstand: {afstand}', x=0, y=0)
oled.show()
```

Hoe een f-string werkt: [Tekst en getallen combineren met f-strings](site:python/docs/tekst/04a-f-strings).
</details>

<details>
<summary>Hoe maak ik de tekst groter? (scale)</summary>

```python
oled.fill("white")
oled.text('Afstand', x=0, y=0)
oled.text('123', x=0, y=16, scale=3)
oled.show()
```

Een letter is 8 × 8 pixels keer `scale`. Met `scale=2` passen er 8 tekens op een regel, met `scale=3` nog 5. `scale` is een heel getal: 1, 2, 3, …
</details>
