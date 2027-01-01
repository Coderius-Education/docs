---
sidebar_position: 3
---

# Een startmenu maken

Veel spellen beginnen met een startmenu. Hier maak je een simpel menu met een knop Start die overschakelt naar het spel. De spatiebalk doet hetzelfde.

:::info
In deze tutorial gebruik je `play.new_button` (zie [7.1 Een knop maken](site:play/docs/ui/knop)), het `global` keyword (zie [4.5 Een score bijhouden](site:play/docs/gebeurtenissen/score_bijhouden)) en `@play.when_key_pressed` (zie [4.1 Gebeurtenissen](site:play/docs/gebeurtenissen/toetsenbord)).
:::

## Het idee

:::tip
Dit is hetzelfde patroon als bij levels: een variabele die bijhoudt welk scherm aan de beurt is, en één functie die naar het andere scherm overschakelt. Wil je verder dan twee schermen, kijk dan bij [9.2 Levels met andere vormen](site:play/docs/levels/andere-vormen). Daar ruim je het oude scherm op met `remove()` in plaats van met `hide()`.
:::

Je maakt een variabele `scherm` die bijhoudt in welk scherm je zit: `'menu'` of `'spel'`. Afhankelijk van de waarde zijn er andere vormen te zien.

## Stap 1: De menu-elementen

Het menu heeft een titel, een knop Start en een regel eronder die zegt dat spatie ook werkt.

```python
import play

scherm = 'menu'

titel = play.new_text(words="Mijn Spel", y=100, font_size=60)
knop = play.new_button(text="Start", y=-50)
uitleg = play.new_text(words="of druk op spatie", y=-120, font_size=24)
```

<PygbagRunner code={`import play

scherm = 'menu'

titel = play.new_text(words="Mijn Spel", y=100, font_size=60)
knop = play.new_button(text="Start", y=-50)
uitleg = play.new_text(words="of druk op spatie", y=-120, font_size=24)`} height={300} />

## Stap 2: De spel-elementen

De spel-elementen maak je alvast aan, maar je verbergt ze:

```python
bal = play.new_circle(color='blue', radius=20)
bal.hide()

score_tekst = play.new_text(words="Score: 0", y=250, font_size=30)
score_tekst.hide()
```

## Stap 3: Overschakelen

Een klik op de knop en een druk op spatie doen hetzelfde. Daarom staat het overschakelen in één gewone functie, `start_spel()`, en roepen de knop en de spatiebalk die allebei aan:

```python
def start_spel():
    global scherm
    if scherm == 'menu':
        scherm = 'spel'

        titel.hide()
        knop.hide()
        uitleg.hide()

        bal.show()
        score_tekst.show()
        bal.start_physics(obeys_gravity=False, x_speed=200, y_speed=150)

@knop.when_clicked
def knop_geklikt():
    start_spel()

@play.when_key_pressed("space")
def spatie():
    start_spel()
```

`start_spel()` kijkt zelf of je nog in het menu zit, dus een tweede druk op spatie doet niets. Een functie met `@knop.when_clicked` erboven kun je niet zelf aanroepen: play maakt er een gebeurtenis van. Daarom staat het overschakelen in een losse functie.

## Het volledige programma

```python
import play

scherm = 'menu'

titel = play.new_text(words="Mijn Spel", y=100, font_size=60)
knop = play.new_button(text="Start", y=-50)
uitleg = play.new_text(words="of druk op spatie", y=-120, font_size=24)

bal = play.new_circle(color='blue', radius=20)
bal.hide()

score_tekst = play.new_text(words="Score: 0", y=250, font_size=30)
score_tekst.hide()

def start_spel():
    global scherm
    if scherm == 'menu':
        scherm = 'spel'

        titel.hide()
        knop.hide()
        uitleg.hide()

        bal.show()
        score_tekst.show()
        bal.start_physics(obeys_gravity=False, x_speed=200, y_speed=150)

@knop.when_clicked
def knop_geklikt():
    start_spel()

@play.when_key_pressed("space")
def spatie():
    start_spel()
```

<PygbagRunner code={`import play

scherm = 'menu'

titel = play.new_text(words="Mijn Spel", y=100, font_size=60)
knop = play.new_button(text="Start", y=-50)
uitleg = play.new_text(words="of druk op spatie", y=-120, font_size=24)

bal = play.new_circle(color='blue', radius=20)
bal.hide()

score_tekst = play.new_text(words="Score: 0", y=250, font_size=30)
score_tekst.hide()

def start_spel():
    global scherm
    if scherm == 'menu':
        scherm = 'spel'

        titel.hide()
        knop.hide()
        uitleg.hide()

        bal.show()
        score_tekst.show()
        bal.start_physics(obeys_gravity=False, x_speed=200, y_speed=150)

@knop.when_clicked
def knop_geklikt():
    start_spel()

@play.when_key_pressed("space")
def spatie():
    start_spel()`} height={300} />

## Opdracht: Game-over scherm

Breid het programma uit met een game-over scherm. Wanneer de bal de onderkant van het scherm raakt, moet het spel stoppen en een "Game Over" tekst tonen. Het veld begint met het volledige programma.

<PygbagRunner code={`import play

scherm = 'menu'

titel = play.new_text(words="Mijn Spel", y=100, font_size=60)
knop = play.new_button(text="Start", y=-50)
uitleg = play.new_text(words="of druk op spatie", y=-120, font_size=24)

bal = play.new_circle(color='blue', radius=20)
bal.hide()

score_tekst = play.new_text(words="Score: 0", y=250, font_size=30)
score_tekst.hide()

def start_spel():
    global scherm
    if scherm == 'menu':
        scherm = 'spel'

        titel.hide()
        knop.hide()
        uitleg.hide()

        bal.show()
        score_tekst.show()
        bal.start_physics(obeys_gravity=False, x_speed=200, y_speed=150)

@knop.when_clicked
def knop_geklikt():
    start_spel()

@play.when_key_pressed("space")
def spatie():
    start_spel()`} height={300} />

<details>
<summary>Klik hier voor een tip.</summary>

Gebruik `@bal.when_touching_wall(wall=play.WallSide.BOTTOM)` om te merken wanneer de bal de onderkant raakt. Maak de tekst "Game Over" bij het begin en verberg hem, net als de bal.

</details>

<details>
<summary>Klik hier voor de oplossing.</summary>

```python
import play

scherm = 'menu'

titel = play.new_text(words="Mijn Spel", y=100, font_size=60)
knop = play.new_button(text="Start", y=-50)
uitleg = play.new_text(words="of druk op spatie", y=-120, font_size=24)

bal = play.new_circle(color='blue', radius=20)
bal.hide()

score_tekst = play.new_text(words="Score: 0", y=250, font_size=30)
score_tekst.hide()

game_over_tekst = play.new_text(words="Game Over", font_size=60, color='red')
game_over_tekst.hide()

def start_spel():
    global scherm
    if scherm == 'menu':
        scherm = 'spel'

        titel.hide()
        knop.hide()
        uitleg.hide()

        bal.show()
        score_tekst.show()
        bal.start_physics(obeys_gravity=False, x_speed=200, y_speed=150)

@knop.when_clicked
def knop_geklikt():
    start_spel()

@play.when_key_pressed("space")
def spatie():
    start_spel()

@bal.when_touching_wall(wall=play.WallSide.BOTTOM)
def onderkant_geraakt():
    global scherm
    if scherm == 'spel':
        scherm = 'gameover'
        bal.hide()
        score_tekst.hide()
        game_over_tekst.show()
```

<PygbagRunner code={`import play

scherm = 'menu'

titel = play.new_text(words="Mijn Spel", y=100, font_size=60)
knop = play.new_button(text="Start", y=-50)
uitleg = play.new_text(words="of druk op spatie", y=-120, font_size=24)

bal = play.new_circle(color='blue', radius=20)
bal.hide()

score_tekst = play.new_text(words="Score: 0", y=250, font_size=30)
score_tekst.hide()

game_over_tekst = play.new_text(words="Game Over", font_size=60, color='red')
game_over_tekst.hide()

def start_spel():
    global scherm
    if scherm == 'menu':
        scherm = 'spel'

        titel.hide()
        knop.hide()
        uitleg.hide()

        bal.show()
        score_tekst.show()
        bal.start_physics(obeys_gravity=False, x_speed=200, y_speed=150)

@knop.when_clicked
def knop_geklikt():
    start_spel()

@play.when_key_pressed("space")
def spatie():
    start_spel()

@bal.when_touching_wall(wall=play.WallSide.BOTTOM)
def onderkant_geraakt():
    global scherm
    if scherm == 'spel':
        scherm = 'gameover'
        bal.hide()
        score_tekst.hide()
        game_over_tekst.show()`} height={300} />

De `if` zorgt dat game over alleen kan komen terwijl het spel bezig is, en maar één keer.

</details>
