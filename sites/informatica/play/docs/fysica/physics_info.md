---
sidebar_position: 2
---

# 2.2 Soorten fysica

### Het type opvragen

<Voorkennis
  items={[
    {site: 'python', to: '/docs/basis/jouw-naam-op-het-scherm', label: 'Jouw naam op het scherm'},
  ]}
/>

Niet elke vorm gedraagt zich hetzelfde. Een bal die rondstuitert is anders dan een platform dat stilstaat.

Met **physics_info()** kun je opvragen welk type fysica een vorm heeft.

```python
import play

cirkel = play.new_circle()
cirkel.start_physics()

cirkel.physics_info()
```

<PygbagRunner code={`import play

cirkel = play.new_circle()
cirkel.start_physics()

cirkel.physics_info()`} height={300} />

Je ziet nu in je console informatie over het type fysica.

### Drie attributen

Welk type fysica een vorm heeft, wordt bepaald door drie attributen:

| Attribuut | Wat doet het? |
| --- | --- |
| **can_move** | `True` = de vorm mag bewegen, `False` = de vorm staat altijd stil |
| **obeys_gravity** | `True` = de zwaartekracht trekt de vorm naar beneden, `False` = geen zwaartekracht |
| **stable** | `True` = de vorm draait niet en valt niet om, `False` = de vorm kan gaan draaien of omvallen bij een botsing |

Door deze drie attributen te combineren, krijg je drie soorten fysica: dynamic, static en kinematic.

## Dynamic

### De instellingen van dynamic

Een **dynamic** vorm beweegt vrij rond. De zwaartekracht en botsingen hebben er invloed op. Dit is de standaard.

<CodeUitleg>

```python showLineNumbers
import play

bal = play.new_circle()
bal.start_physics(can_move=True, obeys_gravity=True, stable=False)

bal.physics_info()
```

<Regel n={4}>
Drie instellingen samen maken deze bal **dynamic**:

- **can_move=True**: de bal mag bewegen
- **obeys_gravity=True**: de bal valt naar beneden
- **stable=False**: de bal mag gaan rollen en draaien als hij ergens tegenaan botst
</Regel>

<Regel n={6}>
Print het gevonden type in je console, zodat je kunt controleren of het klopt.
</Regel>

</CodeUitleg>

### Een dynamic bal

<PygbagRunner code={`import play

bal = play.new_circle()
bal.start_physics(can_move=True, obeys_gravity=True, stable=False)

bal.physics_info()`} height={300} />

De bal valt naar beneden en stuitert. Dat is dynamic gedrag.

## Static

### De instellingen van static

Een **static** vorm staat helemaal stil en kan niet bewegen. Andere vormen kunnen er wel tegenaan botsen.

<CodeUitleg>

```python showLineNumbers
import play

muur = play.new_box(y=-200, width=400, height=20)
muur.start_physics(can_move=False, obeys_gravity=True, stable=True)

muur.physics_info()
```

<Regel n={3}>
Een brede, platte doos onderin het scherm.
</Regel>

<Regel n={4}>
Deze combinatie maakt hem **static**:

- **can_move=False**: de muur kan niet bewegen
- **obeys_gravity=True**: maakt niet uit, want de muur kan toch niet bewegen
- **stable=True**: maakt ook niet uit; een vorm die niet kan bewegen, draait ook niet
</Regel>

</CodeUitleg>

### Een static muur

<PygbagRunner code={`import play

muur = play.new_box(y=-200, width=400, height=20)
muur.start_physics(can_move=False, obeys_gravity=True, stable=True)

muur.physics_info()`} height={300} />

De muur blijft op zijn plek, wat er ook tegenaan botst.

## Kinematic

### De instellingen van kinematic

Een **kinematic** vorm beweegt met een vaste snelheid. De zwaartekracht heeft er geen invloed op, en een botsing duwt hem niet weg. Een dynamic vorm botst er wel tegenaan, maar zelf gaat hij dwars door static vormen heen, ook door de rand van het scherm.

<CodeUitleg>

```python showLineNumbers
import play

platform = play.new_box(width=200, height=20)
platform.start_physics(can_move=True, obeys_gravity=False, stable=True, x_speed=40)

platform.physics_info()
```

<Regel n={4}>
Deze combinatie maakt hem **kinematic**, en `x_speed=40` geeft hem een vaste snelheid naar rechts:

- **can_move=True**: het platform mag bewegen
- **obeys_gravity=False**: het platform valt niet naar beneden
- **stable=True**: het platform draait niet

Pas door `obeys_gravity=False` en `stable=True` samen wordt een bewegende vorm kinematic.
</Regel>

</CodeUitleg>

### Een kinematic platform

<PygbagRunner code={`import play

platform = play.new_box(width=200, height=20)
platform.start_physics(can_move=True, obeys_gravity=False, stable=True, x_speed=40)

platform.physics_info()`} height={300} />

Het platform schuift met snelheid 40 naar rechts en valt niet naar beneden. Bij de rand stopt het niet: het schuift het scherm uit. Een kinematic vorm beweegt alleen zoals jij het zegt. Bij de batjes van Pong verander je zelf hun `y` met de toetsen.

## Overzicht

| Type | can_move | obeys_gravity | stable | Voorbeeld |
| --- | --- | --- | --- | --- |
| **dynamic** | True | True | False | Een bal die rondstuitert |
| **static** | False | -- | -- | Een muur die stilstaat |
| **kinematic** | True | False | True | Een batje dat je bestuurt |

Met `can_move=False` is een vorm altijd static. Kan hij bewegen, dan is hij alleen kinematic met `obeys_gravity=False` én `stable=True`; anders is hij dynamic. Een vorm met `stable=True` die wel valt, is dus dynamic: hij valt alleen niet om.

## Opdracht 2.2.a: Welk type gebruik je?

Stel je maakt een pong-spel. Welk type fysica (**dynamic**, **static** of **kinematic**) zou je gebruiken voor elk van deze onderdelen? Bedenk je antwoord eerst zelf.

| Onderdeel | Type fysica? |
| --- | --- |
| De bal die rondstuitert | ??? |
| Het batje dat je met de muis bestuurt | ??? |
| De muren aan de boven- en onderkant | ??? |

<details>
<summary>Klik hier voor de oplossing.</summary>

| Onderdeel | Type fysica | Waarom? |
| --- | --- | --- |
| De bal | **dynamic** | De bal beweegt vrij rond en reageert op botsingen. |
| Het batje | **kinematic** | Het batje beweegt, maar wordt bestuurd door de speler, niet door de zwaartekracht. |
| De muren | **static** | De muren staan stil en kunnen niet bewegen, maar andere vormen botsen er wel tegenaan. |

</details>

## Opdracht 2.2.b: Herken het type

Voorspel voor elk van de drie vormen in de code welk type fysica het is. Controleer je antwoord daarna: roep voor elke vorm **physics_info()** aan.

```python
import play

vorm_a = play.new_box(x=-200, width=60, height=60, color='blue')
vorm_a.start_physics(can_move=True, obeys_gravity=False, stable=True, y_speed=30)

vorm_b = play.new_circle(x=200, radius=30, color='red')
vorm_b.start_physics(can_move=False, obeys_gravity=False)

vorm_c = play.new_box(y=200, width=60, height=60, color='green')
vorm_c.start_physics(can_move=True, obeys_gravity=True, stable=True)

# roep hier physics_info() aan voor elke vorm
```

<PygbagRunner code={`import play

vorm_a = play.new_box(x=-200, width=60, height=60, color='blue')
vorm_a.start_physics(can_move=True, obeys_gravity=False, stable=True, y_speed=30)

vorm_b = play.new_circle(x=200, radius=30, color='red')
vorm_b.start_physics(can_move=False, obeys_gravity=False)

vorm_c = play.new_box(y=200, width=60, height=60, color='green')
vorm_c.start_physics(can_move=True, obeys_gravity=True, stable=True)

# roep hier physics_info() aan voor elke vorm`} height={300} />

<details>
<summary>Klik hier voor de oplossing.</summary>

```python
import play

vorm_a = play.new_box(x=-200, width=60, height=60, color='blue')
vorm_a.start_physics(can_move=True, obeys_gravity=False, stable=True, y_speed=30)
print("vorm_a:")
vorm_a.physics_info()

vorm_b = play.new_circle(x=200, radius=30, color='red')
vorm_b.start_physics(can_move=False, obeys_gravity=False)
print("vorm_b:")
vorm_b.physics_info()

vorm_c = play.new_box(y=200, width=60, height=60, color='green')
vorm_c.start_physics(can_move=True, obeys_gravity=True, stable=True)
print("vorm_c:")
vorm_c.physics_info()
```

<PygbagRunner code={`import play

vorm_a = play.new_box(x=-200, width=60, height=60, color='blue')
vorm_a.start_physics(can_move=True, obeys_gravity=False, stable=True, y_speed=30)
print("vorm_a:")
vorm_a.physics_info()

vorm_b = play.new_circle(x=200, radius=30, color='red')
vorm_b.start_physics(can_move=False, obeys_gravity=False)
print("vorm_b:")
vorm_b.physics_info()

vorm_c = play.new_box(y=200, width=60, height=60, color='green')
vorm_c.start_physics(can_move=True, obeys_gravity=True, stable=True)
print("vorm_c:")
vorm_c.physics_info()`} height={300} />

- **vorm_a** is kinematic: hij kan bewegen, heeft geen zwaartekracht en is stabiel. Hij schuift langzaam omhoog en gaat door de bovenrand het scherm uit.
- **vorm_b** is static: met `can_move=False` doen de andere twee er niet toe.
- **vorm_c** is dynamic, ook al is hij stabiel: hij valt, want `obeys_gravity=True`. Door `stable=True` valt hij alleen niet om.

</details>

:::info[Waar kom je dit later weer tegen?]
Bij [Pong (eindproject)](site:play/docs/jouw_project/pong) pas je deze drie types direct toe: de bal is **dynamic**, de batjes zijn **kinematic**, en de muren zijn **static**. Opdracht 2.2.a is feitelijk al de voorbereiding op die keuze.
:::
