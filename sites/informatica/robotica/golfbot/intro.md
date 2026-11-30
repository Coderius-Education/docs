---
sidebar_position: 1
---
import useBaseUrl from '@docusaurus/useBaseUrl';
import ObjViewer from '@site/src/components/ObjViewer';

# De Golfbot

## Welkom

Leuk dat je er bent. Je gaat je eigen **Golfbot** bouwen: een robotje van Lego dat een balletje wegtikt, net als bij minigolf. Eerst leer je de onderdelen kennen en programmeer je ze met **blokken**. Daarna bouw je het robotje en de baan.

Je hoeft hier niets voor te kunnen. Ook als je nog nooit hebt geprogrammeerd, kom je er helemaal doorheen.

#### Wat is een robot?

Jouw Golfbot voelt straks met een sensor of er een balletje ligt, en slaat het dan weg. Zo'n machine heet een **robot**: je kunt hem programmeren, en hij reageert zelf op wat er om hem heen gebeurt.

#### Wat ga je doen?

1. Leer [de microcontroller](site:robotica/golfbot/microcontroller) kennen, het brein van je robot, en zet er in [Easybloqs](site:robotica/golfbot/easybloqs) je eerste programma op.
2. Sluit [de IR-sensor](site:robotica/golfbot/ir-sensor) aan, die de bal ziet.
3. Laat [de servo](site:robotica/golfbot/servo) bewegen, de motor van de arm.
4. Zet ze samen: [zie de bal, sla de bal](site:robotica/golfbot/bal-slaan).
5. [Bouw de toren](site:robotica/golfbot/bouwen) van Lego en maak [de houten baan](site:robotica/golfbot/hout).
6. Maak [de arm](site:robotica/golfbot/arm), en sla een hole in one.
7. Kies [een uitbreiding](site:robotica/golfbot/uitbreiding): een eigen hoofd uit de 3D-printer, of een lampje dat een hole in one viert.

## Bekijk het robotje

Hieronder staat de Golfbot in 3D. Sleep met je muis of vinger om hem te draaien, en zoom met het scrollwiel of met twee vingers. **Volledig scherm** rechtsboven in het model maakt hem zo groot als je scherm; Esc of **Sluiten** brengt je terug.

<ObjViewer src="/models/golfer.obj" mtl="/models/golfer.mtl" />

Wil je zelf sleutelen aan het model? <a href={useBaseUrl('/golfbot/golfer.io')} download>Download het model</a> en open het in het gratis programma BrickLink Studio.

## Controlevraag

<Voorspel soort="Controlevraag" vraag="Welke van deze machines is een robot?">
  <Keuze uitleg="Een ventilator heeft een motor, maar merkt niets van wat er om hem heen gebeurt. Hij draait gewoon zolang hij aan staat.">Een ventilator die draait zolang de stekker erin zit</Keuze>
  <Keuze goed uitleg="Zijn programma zegt wat hij doet, en met zijn sensor merkt hij waar hij tegenaan botst.">Een stofzuiger die zelf om de bank heen rijdt, omdat een sensor ziet waar hij tegenaan botst</Keuze>
  <Keuze uitleg="Een fiets doet zelf niets: jij trapt en jij stuurt.">Jouw fiets, die rijdt zolang jij trapt</Keuze>
  <Uitleg>

De robotstofzuiger. Je kunt hem programmeren, en hij reageert zelf op wat er om hem heen gebeurt. Je Golfbot doet straks hetzelfde met de bal.

  </Uitleg>
</Voorspel>

---

*Lesmateriaal ClickGolfer, zoals de Golfbot eerst heette: ©Stichting Leaphy. Robotontwerp en lesmateriaal: Roeland Smith, Ronald Moesbergen en Peter Kaim.*
