---
sidebar_position: 2
---

# De microcontroller

Het brein van je Golfbot is een **microcontroller**: een heel klein computertje op één plaatje. Hij doet precies wat jouw programma zegt. Jouw microcontroller heet **Arduino Nano**.

## Pinnen

Langs de randen van de Arduino zitten pootjes: de **pinnen**. Op een pin sluit je een onderdeel aan, zoals een sensor of een motor. Elke pin heeft een naam:

- **A0** tot en met **A7**: hier lees je een getal uit. Daar komt straks de sensor op.
- **D2** tot en met **D13**: hiermee stuur je iets aan, zoals straks de motor.

## Het shield

De Arduino zit vast op een groene plaat: het **shield**. Daarmee sluit je makkelijk iets aan, zonder solderen.

![Het groene shield met in het midden de blauwe Arduino Nano. Links zit een sensor vast op de rij van A0, rechts een servomotor op de rij van D9. Onderaan zitten de aan-uitknop en de aansluiting voor de stroom.](@site/static/fritzing/golfbot_bb.png)

Naast elke pin van de Arduino zitten op het shield drie pinnetjes op een rij:

| Pinnetje | Waarvoor |
|---|---|
| Signaal | het getal of het bericht van de pin, bijvoorbeeld **A0** |
| 5V | stroom voor het onderdeel |
| GND | de min, de weg terug voor de stroom |

Een onderdeel heeft daarom meestal drie draadjes: een voor het signaal, een voor 5V en een voor GND.

## Signaal en ON/OFF

#### Welk pinnetje is het signaal?

Boven de rijen staat bij twee pinnetjes `<5V` en `<GND`. Bij het signaal staat niets. Dat is het pinnetje het dichtst bij de naam van de pin, zoals **A0/D14** of **D9**. Bij A0 staat ook D14: die pin heeft twee namen. In deze lessen heet hij A0.

#### Aan en uit

Onderaan het shield zit een schuifknop, **ON/OFF**. Die zet de stroom van een batterij of adapter aan en uit. Zit de usb-kabel in je robot, dan krijgt hij ook stroom van je laptop, ook met het schuifje op OFF: het lampje op de Arduino blijft dan branden.

Wil je iets aansluiten, haal dan eerst de usb-kabel uit je robot en zet ON/OFF op OFF. Pas dan staat er geen stroom meer op de pinnen.

![Uitsnede van het shield: het schuifje met ON links en OFF rechts, naast de tekst VIN = 3-16Vdc.](@site/static/fritzing/golfbot_aan-uit.png)

## Controlevraag

<Voorspel soort="Controlevraag" vraag="Je sluit een sensor aan. Het draadje van het signaal en dat van 5V zitten goed, maar het draadje van GND vergeet je. Werkt de sensor?">
  <Keuze goed uitleg="GND is de weg terug. Zonder die weg loopt er geen stroom door de sensor.">Nee, want de stroom kan niet terug</Keuze>
  <Keuze uitleg="Het signaal komt van de sensor zelf. Zonder stroom maakt hij geen signaal.">Ja, want het signaal komt goed aan</Keuze>
  <Keuze uitleg="Stroom moet heen en terug: via 5V erin, en via GND terug. Alleen 5V is niet genoeg.">Ja, want 5V geeft hem stroom</Keuze>
  <Uitleg>

Nee. Een onderdeel heeft alle drie de draadjes nodig: **5V** en **GND** voor de stroom, heen en terug, en het signaal voor het getal of het bericht.

  </Uitleg>
</Voorspel>

Weet je hoe het shield werkt? Dan ga je nu [programmeren in Easybloqs](site:robotica/golfbot/easybloqs).
