---
sidebar_position: 3
---

# 2.3 Fysica-eigenschappen

<Voorkennis
  items={[
    {site: 'python', to: '/docs/functies/functies', label: 'Functies'},
  ]}
/>

Je hebt al geleerd hoe je vormen kunt laten bewegen en welke soorten fysica er zijn. Maar er is meer. Met eigenschappen als **bounciness**, **mass** en **sensor** kun je het gedrag van je vormen fijner instellen.

## Bounciness (stuiteren)

### Terugkaatsen

`bounciness` bepaalt hoe hard een vorm terugkaatst na een botsing.

- `1.0` = de vorm kaatst net zo hard terug als dat deze aankwam (dit is het maximum, en ook de standaard)
- `0.0` = de vorm kaatst helemaal niet terug

### Een stuiterende bal

De bal in dit voorbeeld heeft `bounciness=1.0` en valt op een vloer:

```python
import play

vloer = play.new_box(y=-200, width=600, height=20)

bal = play.new_circle(y=200, radius=20)
bal.start_physics(bounciness=1.0)
```

<PygbagRunner code={`import play

vloer = play.new_box(y=-200, width=600, height=20)

bal = play.new_circle(y=200, radius=20)
bal.start_physics(bounciness=1.0)`} height={300} />

De bal stuitert bijna eindeloos op en neer (maar verliest heel langzaam energie).

### Opdracht 2.3.a: Stuiterballen vergelijken

Maak drie ballen naast elkaar met verschillende `bounciness` waarden: `0.2`, `0.6` en `1.0`. Laat ze allemaal vanaf dezelfde hoogte vallen op een vloer. Welke bal stuitert het hoogst?

<PygbagRunner code={`import play
`} height={300} />

<details>
<summary>Klik hier voor een tip.</summary>

Drie ballen betekent drie keer `new_circle` en drie keer `start_physics`. Zet ze met verschillende `x`-waarden naast elkaar en geef ze dezelfde `y`, anders vallen ze niet van dezelfde hoogte.

</details>

<details>
<summary>Klik hier voor de oplossing.</summary>

```python
import play

vloer = play.new_box(y=-200, width=600, height=20)

bal_a = play.new_circle(x=-150, y=200, radius=20, color='red')
bal_a.start_physics(bounciness=0.2)

bal_b = play.new_circle(x=0, y=200, radius=20, color='blue')
bal_b.start_physics(bounciness=0.6)

bal_c = play.new_circle(x=150, y=200, radius=20, color='green')
bal_c.start_physics(bounciness=1.0)
```

<PygbagRunner code={`import play

vloer = play.new_box(y=-200, width=600, height=20)

bal_a = play.new_circle(x=-150, y=200, radius=20, color='red')
bal_a.start_physics(bounciness=0.2)

bal_b = play.new_circle(x=0, y=200, radius=20, color='blue')
bal_b.start_physics(bounciness=0.6)

bal_c = play.new_circle(x=150, y=200, radius=20, color='green')
bal_c.start_physics(bounciness=1.0)`} height={300} />

De groene bal (`bounciness=1.0`) stuitert het hoogst.

</details>

## Mass (massa)

### Zwaar tegen licht

`mass` bepaalt hoe "zwaar" een vorm is. Dit merk je bij botsingen: een zware vorm duwt een lichte vorm makkelijker weg.

```python
import play

licht = play.new_circle(x=-200, radius=20, color='red')
licht.start_physics(obeys_gravity=False, x_speed=50, mass=1)

zwaar = play.new_circle(x=200, radius=40, color='blue')
zwaar.start_physics(obeys_gravity=False, x_speed=-50, mass=10)
```

<PygbagRunner code={`import play

licht = play.new_circle(x=-200, radius=20, color='red')
licht.start_physics(obeys_gravity=False, x_speed=50, mass=1)

zwaar = play.new_circle(x=200, radius=40, color='blue')
zwaar.start_physics(obeys_gravity=False, x_speed=-50, mass=10)`} height={300} />

De blauwe bal (mass=10) duwt de rode bal (mass=1) makkelijk weg.

### Opdracht 2.3.b: Botsende ballen

Maak twee ballen die naar elkaar toe bewegen, allebei met `mass=1`. Wat gebeurt er als ze botsen?

Verander daarna de massa van één bal naar `mass=20`. Wat is het verschil?

<PygbagRunner code={`import play
`} height={300} />

<details>
<summary>Klik hier voor een tip.</summary>

Naar elkaar toe bewegen betekent dat de een een positieve `x_speed` heeft en de ander een negatieve. Zet ook `obeys_gravity=False`: dan blijven ze op dezelfde hoogte en zie je alleen wat de botsing doet.

</details>

<details>
<summary>Klik hier voor de oplossing.</summary>

```python
import play

bal_a = play.new_circle(x=-200, radius=20, color='red')
bal_a.start_physics(obeys_gravity=False, x_speed=50, mass=1)

bal_b = play.new_circle(x=200, radius=20, color='blue')
bal_b.start_physics(obeys_gravity=False, x_speed=-50, mass=20)
```

<PygbagRunner code={`import play

bal_a = play.new_circle(x=-200, radius=20, color='red')
bal_a.start_physics(obeys_gravity=False, x_speed=50, mass=1)

bal_b = play.new_circle(x=200, radius=20, color='blue')
bal_b.start_physics(obeys_gravity=False, x_speed=-50, mass=20)`} height={300} />

Met `mass=1` voor allebei ruilen de ballen van snelheid: elk kaatst met snelheid 50 terug. Met `mass=20` rijdt de zware bal na de botsing door in zijn eigen richting, alleen wat trager. De lichte bal vliegt bijna drie keer zo snel terug als hij kwam. Wil je in een spel dat een bal iets wegslaat zonder zelf af te remmen, maak hem dan veel zwaarder.

</details>

## Sensor

### Wat een sensor doet

In [2.1](site:play/docs/fysica/links_en_rechts#een-tekst-in-de-weg) stuiterde de
bal terug tegen een tekst. Elke vorm houdt andere vormen tegen, ook als je er
zelf geen `start_physics()` op aanroept: een vierkant, een tekst, en ook een
vorm met `transparency=0` die je niet ziet.

Met **`sensor`** zet je dat uit. Een sensor merkt nog wel dat iets hem raakt, en
`when_touching` gaat dan nog steeds af, maar hij houdt niets tegen. Zo maak je een
scorezone, een finish, of een tekst waar de bal overheen vliegt.

- `True` = de vorm is een sensor (objecten gaan er doorheen)
- `False` = de vorm is normaal en blokkeert andere vormen (dit is de standaard)

Geef een sensor ook `can_move=False` mee. `start_physics()` zet anders de
zwaartekracht aan, en dan valt je zone van het scherm.

### Een zone als sensor

De groene zone in dit programma is een sensor. Raakt de bal hem, dan verschijnt er een tekst:

<CodeUitleg>

```python showLineNumbers
import play

vloer = play.new_box(y=-200, width=600, height=20)

bal = play.new_circle(y=200, radius=20)
bal.start_physics()

zone = play.new_box(y=0, width=200, height=100, color='green', transparency=50)
zone.start_physics(can_move=False, sensor=True)

tekst = play.new_text("", y=250, font_size=30)

@bal.when_touching(zone)
def in_de_zone():
    tekst.words = "In de zone!"
```

<Regel n={3}>
De vloer. Deze krijgt geen `start_physics()`, dus hij staat stil. De bal stuitert erop terug, want zijn `bounciness` staat standaard op `1.0`.
</Regel>

<Regel n={5} tot={6}>
De bal, met fysica aan. Zonder die tweede regel valt hij niet.
</Regel>

<Regel n={8}>
De zone. `transparency=50` maakt hem half doorzichtig, zodat je kunt zien waar hij zit.
</Regel>

<Regel n={9}>
De kern van dit voorbeeld: **sensor=True** betekent dat de zone botsingen wel merkt, maar niets tegenhoudt. Door `can_move=False` blijft de zone op zijn plek.
</Regel>

<Regel n={11}>
Een lege tekst bovenin, klaar om straks gevuld te worden.
</Regel>

<Regel n={13}>
Een regel met `@` ervoor heet een **decorator**. Hij koppelt de functie eronder aan een gebeurtenis: play roept `in_de_zone` aan zolang de bal de zone raakt, dus jij hoeft dat nergens zelf te doen. Meer over decorators lees je in [4.2 Gebeurtenissen bij een vorm](site:play/docs/gebeurtenissen/vormen#de-event-decorator).
</Regel>

<Regel n={15}>
Zet de melding op het scherm.
</Regel>

</CodeUitleg>

### De zone uitproberen

<PygbagRunner code={`import play

vloer = play.new_box(y=-200, width=600, height=20)

bal = play.new_circle(y=200, radius=20)
bal.start_physics()

zone = play.new_box(y=0, width=200, height=100, color='green', transparency=50)
zone.start_physics(can_move=False, sensor=True)

tekst = play.new_text("", y=250, font_size=30)

@bal.when_touching(zone)
def in_de_zone():
    tekst.words = "In de zone!"`} height={300} />

De bal valt door de groene zone heen (want die is een sensor), maar de tekst verandert zodra ze elkaar raken.

### Tijdens het spel

Je kunt `sensor` ook tijdens het spel veranderen. Met deze regel houdt de zone de bal weer tegen:

```python
zone.physics.sensor = False
```

:::info[Waar kom je dit later weer tegen?]
- `when_touching` zie je terug bij [4.2 Gebeurtenissen bij een vorm](site:play/docs/gebeurtenissen/vormen) om botsingen af te handelen.
- `bounciness` is essentieel bij [Pong (eindproject)](site:play/docs/jouw_project/pong): zonder stuiterende bal is er geen spel.
- Sensors zijn handig voor scorezones en triggers — denk aan een onzichtbaar vakje waar je een punt scoort.
:::

### Opdracht 2.3.c: Scorezone

Maak een spel met:
1. Een vloer onderaan het scherm
2. Een doorzichtige scorezone (gebruik `sensor=True`, `can_move=False` en `transparency=50`) in het midden van het scherm
3. Een bal die van boven valt
4. Een tekst "Punt." zodra de bal door de scorezone valt

<PygbagRunner code={`import play
`} height={300} />

<details>
<summary>Klik hier voor een tip.</summary>

Gebruik `@bal.when_touching(zone)` om te detecteren wanneer de bal de zone raakt. De bal valt er doorheen omdat de zone een sensor is.

</details>

<details>
<summary>Klik hier voor de oplossing.</summary>

```python
import play

vloer = play.new_box(y=-200, width=600, height=20)

zone = play.new_box(y=0, width=200, height=100, color='green', transparency=50)
zone.start_physics(can_move=False, sensor=True)

bal = play.new_circle(y=200, radius=20, color='red')
bal.start_physics()

tekst = play.new_text("", y=250, font_size=30)

@bal.when_touching(zone)
def punt():
    tekst.words = "Punt."
```

<PygbagRunner code={`import play

vloer = play.new_box(y=-200, width=600, height=20)

zone = play.new_box(y=0, width=200, height=100, color='green', transparency=50)
zone.start_physics(can_move=False, sensor=True)

bal = play.new_circle(y=200, radius=20, color='red')
bal.start_physics()

tekst = play.new_text("", y=250, font_size=30)

@bal.when_touching(zone)
def punt():
    tekst.words = "Punt."`} height={300} />

De bal valt door de groene zone en stuitert op de vloer, en daarna weer door de zone omhoog. Zodra de bal de zone raakt, verschijnt "Punt.".

</details>

## Er gaat iets mis

### De zone valt weg

Je zone verdwijnt onder uit het scherm, en de tekst verandert nooit.

**Oorzaak:** `start_physics()` geeft een vorm zwaartekracht, ook een sensor. De
zone valt dus net zo hard als de bal, en de bal haalt hem nooit in.

**Oplossing:** geef `can_move=False` mee, dan blijft de zone staan.

```python
# FOUT
zone.start_physics(sensor=True)

# GOED
zone.start_physics(can_move=False, sensor=True)
```
