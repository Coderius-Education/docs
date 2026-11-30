---
sidebar_position: 4
---
import Blokken from '@site/src/components/Blokken';
import uitlezen from './blokken/sensor-uitlezen.json';
import balKlaar from './blokken/bal-klaar.json';
import SensorSimulator from '@site/src/components/SensorSimulator';

# De IR-sensor

Of er een bal ligt, ziet je Golfbot met de **IR-sensor**. Die stuurt onzichtbaar licht naar voren en meet hoeveel daarvan terugkomt. Ligt er een bal voor, dan komt er meer licht terug, en dan wordt het getal van de sensor **lager**.

## Aansluiten

### Draadjes op A0

Haal de usb-kabel uit je robot en zet **ON/OFF** op OFF. Sluit de sensor dan aan op de rij van **A0** op het [shield](site:robotica/golfbot/microcontroller):

![Uitsnede van het schema: de blauwe sensor linksboven, met de rode draad naar 5V, de zwarte naar GND en de oranje naar het signaal van A0 op het shield. De pin D0 van de sensor blijft leeg.](@site/static/fritzing/golfbot_sensor.png)

| Pin van de sensor | Komt op |
|---|---|
| **VCC** (rode draad) | 5V |
| **GND** (zwarte draad) | GND |
| **A0** (oranje draad) | het signaal van **A0**: het pinnetje het dichtst bij de naam A0/D14 |

### D0 blijft leeg

De sensor heeft ook een pin **D0**, maar die laat je leeg. D0 zegt alleen "wel bal" of "geen bal". Op **A0** krijg je een getal, en dan kies je zelf vanaf welk getal er een bal ligt.

Op het shield staat ook een D0, bij **D0/TX1**. Daar sluit je niets op aan, want over D0 en D1 van het shield gaat je programma via de usb-kabel naar de Arduino.

Zit alles vast? Steek de usb-kabel er dan weer in en zet **ON/OFF** op ON.

## Uitlezen: het getal op het scherm

### Blokken neerzetten

<Blokken programma={uitlezen} beschrijving="Leaphy, met daarin herhaal voor altijd. Daarin: Toon op scherm Lees anapin A0, en daarna duurt 500 ms." />

Sleep **herhaal voor altijd** uit **Denk stappen** in het Leaphy-blok: wat erin staat, doet je robot steeds opnieuw.

Het getal van de sensor lees je met **Lees anapin A0** uit de groep **Sensoren**; anapin is kort voor analoge pin. Pak niet **Lees digipin**, dat erboven staat: dat geeft alleen 0 of 1. Sleep Toon op scherm uit Actuatoren in herhaal voor altijd, het blok met één vakje, en zet Lees anapin in dat vakje.

Onder Toon op scherm komt **duurt 500 ms** uit Denk stappen: zo kun je elk getal lezen. In Easybloqs heet het blok **Duurt** en staat er eerst 1000; typ 500. Achter het getal staat een keuzelijstje met ms, μs en s. Laat dat op **ms** staan.

### Getal aflezen

Klik op **Upload naar robot** en open het scherm met de knop **Toon output op scherm**, zoals bij [je eerste programma](site:robotica/golfbot/easybloqs). Er verschijnt elke halve seconde een nieuw getal. Leg een bal voor de sensor en haal hem weer weg. Wordt het getal lager met een bal ervoor? Schrijf twee getallen op: een zonder bal en een met bal.

<Voorspel soort="Controlevraag" vraag="Je haalt het blok duurt 500 ms weg en uploadt opnieuw. Wat zie je op het scherm?">
  <Keuze goed uitleg="Zonder duurt leest je robot meteen weer, heel vaak per seconde.">Heel veel getallen, zo snel dat je ze bijna niet kunt lezen</Keuze>
  <Keuze uitleg="Herhaal voor altijd staat er nog. Alleen het wachten is weg.">Nog maar één getal, en daarna niets meer</Keuze>
  <Keuze uitleg="De halve seconde kwam van duurt 500 ms, en dat blok is weg.">Hetzelfde als eerst: elke halve seconde een getal</Keuze>
  <Uitleg>

Zonder **duurt** wacht je robot nergens meer. Hij leest de sensor, zet het getal op het scherm en begint meteen opnieuw. Daarom staat duurt erin: zo kun jij elk getal lezen.

  </Uitleg>
</Voorspel>

## Een grens kiezen

Zonder bal geeft je sensor een hoog getal, met een bal een laag getal. Je robot moet dus weten vanaf welk getal er een bal ligt. Dat getal kies je zelf: het heet je **grens**. Is het getal op A0 kleiner dan je grens, dan ligt er een bal.

#### Oefen zonder robot

Schuif met de muis of je vinger, of klik op een schuifje en gebruik de pijltjestoetsen. De getallen zijn een voorbeeld. Jouw sensor geeft andere getallen. Bij Reageren kies je je grens met de getallen die jij bij Uitlezen opschreef.

<SensorSimulator />

{/* stijl-uitzondering: uitroepteken citaat van de tekst die het programma op het scherm zet */}

1. Schuif de bal naar de sensor. Wat doet het getal?
2. Laat de grens op 300 staan. Bij welke afstanden verschijnt "klaar om te golfen!"?
3. Kies een grens zodat de zin verschijnt als de bal op 3 cm of dichterbij ligt, en niet als hij verder weg ligt.
4. Zet een vinkje bij **Geen bal** en schuif de grens helemaal naar rechts. Wat zie je?

<details>
<summary>Antwoord</summary>

1. Het getal wordt lager als de bal dichterbij komt. Zonder bal is het het hoogst.
2. Op 2 cm en dichterbij. Op 3 cm is het getal 399, en dat is niet kleiner dan 300.
3. Een grens van 400 tot en met 550, bijvoorbeeld 500. Op 3 cm is het getal 399 en op 4 cm 555. Je grens moet daar tussenin liggen.
4. De zin verschijnt, terwijl er geen bal ligt. Je grens is dan hoger dan het getal zonder bal, en je robot denkt steeds dat er een bal ligt.

</details>

## Reageren: als er een bal ligt

### Als … dan bouwen

<Blokken programma={balKlaar} beschrijving="Leaphy, met daarin herhaal voor altijd. Daarin: als Lees anapin A0 kleiner is dan 300, dan Toon op scherm 'klaar om te golfen!'. Daarna duurt 500 ms." />

Nu beslist je robot zelf. Met **als … dan** uit **Denk stappen** kijkt hij of het getal kleiner is dan een grens; in het voorbeeld is dat 300. In die groep staan twee blokken **als**: neem het eerste, zonder **anders**. Je bouwt verder op het programma van Uitlezen:

1. Sleep als … dan in herhaal voor altijd, helemaal bovenaan. Toon op scherm en duurt schuiven eronder.
2. Sleep Toon op scherm in het gat onder als … dan. Duurt gaat mee: sleep het terug, onder als … dan.
3. Sleep het vergelijkblok uit **Getal blokken** in het gat achter het woord als. Er staat eerst `1 = 1` in.
4. Sleep Lees anapin A0 naar het linkervakje. In Toon op scherm komt het tekstvakje terug: typ `klaar om te golfen!`.
5. Klik op het `=`, kies **`<`**, en typ rechts je grens.

### Klaar om te golfen

{/* stijl-uitzondering: uitroepteken citaat van de tekst die het programma op het scherm zet */}

Klik op **Upload naar robot**, open het scherm en leg een bal voor de sensor. Is het getal kleiner dan je grens, dan ligt er een bal en verschijnt "klaar om te golfen!" op het scherm. Haal je de bal weg, dan komt er niets meer bij.

:::tip
300 is maar een voorbeeld. Gebruik de getallen die jij bij Uitlezen hebt opgeschreven, en kies een grens die er netjes tussenin ligt.
:::

## Er gaat iets mis

<Probleem titel="Het getal op het scherm verandert niet als je een bal voor de sensor legt.">

**Oorzaak:** de oranje draad zit niet op het signaal van A0, of de sensor krijgt geen stroom.

**Oplossing:** haal de usb-kabel uit je robot en vergelijk je draden met de tabel bij Aansluiten: oranje op het signaal van A0, rood op 5V en zwart op GND.

</Probleem>

<Probleem titel="Op het scherm staat alleen 0 of 1.">

**Oorzaak:** je pakte **Lees digipin** in plaats van **Lees anapin**. Die twee staan in **Sensoren** onder elkaar. Lees digipin geeft alleen 0 of 1, en kijkt naar een andere pin dan A0.

**Oplossing:** sleep Lees digipin terug naar de groepen links, en zet **Lees anapin A0** op zijn plek.

</Probleem>

{/* stijl-uitzondering: uitroepteken citaat van de tekst die het programma op het scherm zet */}

<Probleem titel="Er verschijnt nooit 'klaar om te golfen!', ook niet met een bal.">

**Oorzaak:** in het vergelijkblok staat nog **`=`**, of de grens klopt niet. Met **`=`** moet het getal precies gelijk zijn aan je grens, en dat gebeurt bijna nooit.

**Oplossing:** klik op het teken in het vergelijkblok en kies **`<`**. Kies als grens een getal tussen je twee getallen van Uitlezen.

**Zelf vinden:** kijk naar het getal dat je bij Uitlezen met een bal opschreef. Is dat kleiner dan je grens, dan ligt het aan het teken.

</Probleem>

## Controlevraag

<Voorspel soort="Controlevraag" vraag="Je zet de oranje draad per ongeluk op het signaal van A1, en uploadt het programma van Uitlezen. Wat zie je op het scherm?">
  <Keuze goed uitleg="Je programma leest A0, en daar zit de sensor niet meer op.">Getallen die niet lager worden als je een bal voor de sensor legt</Keuze>
  <Keuze uitleg="Je programma leest alleen de pin die in Lees anapin staat, en dat is A0.">Hetzelfde als eerst, want A0 en A1 zijn allebei een anapin</Keuze>
  <Keuze uitleg="Toon op scherm zet nog steeds elke halve seconde een getal neer, alleen komt het niet van je sensor.">Niets, het scherm blijft leeg</Keuze>
  <Uitleg>

Je programma leest de pin die in **Lees anapin** staat. Zit de sensor op A1, zet de draad dan terug op A0, of kies in het blok **A1**.

  </Uitleg>
</Voorspel>

Ziet je robot de bal? Dan leer je nu [de servo](site:robotica/golfbot/servo) bewegen.
