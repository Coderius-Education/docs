---
sidebar_position: 3
---

# 6.3 Instellingen opslaan

Naast de high score kun je ook instellingen van de speler opslaan. Denk aan de moeilijkheidsgraad, de kleur van de speler, of het geluid aan of uit staat.

## Een instelling gebruiken

Een instelling haal je op als het spel start, en daarna doet je spel er iets mee. Hier bepaalt de moeilijkheid hoe snel de bal gaat:

```python
import play

database = play.new_database()

moeilijkheid = database.get_data('moeilijkheid', 'makkelijk')

snelheid = 100
if moeilijkheid == 'moeilijk':
    snelheid = 300

bal = play.new_circle(color='red', radius=20)
bal.start_physics(obeys_gravity=False, x_speed=snelheid, y_speed=snelheid)
play.new_text(words=f"Moeilijkheid: {moeilijkheid}", y=250)
```

<PygbagRunner code={`import play

database = play.new_database()

moeilijkheid = database.get_data('moeilijkheid', 'makkelijk')

snelheid = 100
if moeilijkheid == 'moeilijk':
    snelheid = 300

bal = play.new_circle(color='red', radius=20)
bal.start_physics(obeys_gravity=False, x_speed=snelheid, y_speed=snelheid)
play.new_text(words=f"Moeilijkheid: {moeilijkheid}", y=250)`} height={300} />

Staat er nog niets in de database, dan krijg je de default `'makkelijk'` en een rustige bal. Zet eens `database.set_data('moeilijkheid', 'moeilijk')` boven de regel met `get_data` en speel opnieuw. Elke instelling krijgt zo een eigen sleutel, naast bijvoorbeeld `'punten'` voor je score.

## Opdracht 6.3.a: Kleur onthouden

Maak een programma waarbij:
1. Een cirkel op het scherm staat
2. Met de toets `r` wordt de cirkel rood, met `b` blauw, met `g` groen
3. De gekozen kleur wordt opgeslagen in de database
4. Als je het programma opnieuw start, heeft de cirkel meteen de kleur die je de vorige keer had gekozen

<PygbagRunner code={`import play
`} height={300} />

<details>
<summary>Klik hier voor een tip.</summary>

Haal bij het aanmaken van de cirkel de kleur op uit de database met een default waarde, bijvoorbeeld `'black'`.

</details>

<details>
<summary>Klik hier voor de oplossing.</summary>

```python
import play

database = play.new_database()

kleur = database.get_data('kleur', 'black')

cirkel = play.new_circle(color=kleur, radius=80)

@play.when_key_pressed("r")
def rood():
    cirkel.color = 'red'
    database.set_data('kleur', 'red')

@play.when_key_pressed("b")
def blauw():
    cirkel.color = 'blue'
    database.set_data('kleur', 'blue')

@play.when_key_pressed("g")
def groen():
    cirkel.color = 'green'
    database.set_data('kleur', 'green')
```

<PygbagRunner code={`import play

database = play.new_database()

kleur = database.get_data('kleur', 'black')

cirkel = play.new_circle(color=kleur, radius=80)

@play.when_key_pressed("r")
def rood():
    cirkel.color = 'red'
    database.set_data('kleur', 'red')

@play.when_key_pressed("b")
def blauw():
    cirkel.color = 'blue'
    database.set_data('kleur', 'blue')

@play.when_key_pressed("g")
def groen():
    cirkel.color = 'green'
    database.set_data('kleur', 'green')`} height={300} />

</details>

## Opdracht 6.3.b: Moeilijkheid kiezen

Maak een programma waarbij:
1. De moeilijkheid wordt opgehaald uit de database (default: `'makkelijk'`)
2. De moeilijkheid staat op het scherm
3. Met de toets `1` kies je makkelijk, met `2` normaal, met `3` moeilijk
4. De keuze wordt opgeslagen in de database

<PygbagRunner code={`import play
`} height={300} />

<details>
<summary>Klik hier voor een tip.</summary>

Je krijgt drie bijna identieke functies, één per toets. Elke functie doet twee dingen: de keuze opslaan én de tekst op het scherm bijwerken. Vergeet de tweede niet, anders lijkt er niets te gebeuren.

</details>

<details>
<summary>Klik hier voor de oplossing.</summary>

```python
import play

database = play.new_database()

moeilijkheid = database.get_data('moeilijkheid', 'makkelijk')

tekst = play.new_text(words=f"Moeilijkheid: {moeilijkheid}")

@play.when_key_pressed("1")
def makkelijk():
    database.set_data('moeilijkheid', 'makkelijk')
    tekst.words = "Moeilijkheid: makkelijk"

@play.when_key_pressed("2")
def normaal():
    database.set_data('moeilijkheid', 'normaal')
    tekst.words = "Moeilijkheid: normaal"

@play.when_key_pressed("3")
def moeilijk():
    database.set_data('moeilijkheid', 'moeilijk')
    tekst.words = "Moeilijkheid: moeilijk"
```

<PygbagRunner code={`import play

database = play.new_database()

moeilijkheid = database.get_data('moeilijkheid', 'makkelijk')

tekst = play.new_text(words=f"Moeilijkheid: {moeilijkheid}")

@play.when_key_pressed("1")
def makkelijk():
    database.set_data('moeilijkheid', 'makkelijk')
    tekst.words = "Moeilijkheid: makkelijk"

@play.when_key_pressed("2")
def normaal():
    database.set_data('moeilijkheid', 'normaal')
    tekst.words = "Moeilijkheid: normaal"

@play.when_key_pressed("3")
def moeilijk():
    database.set_data('moeilijkheid', 'moeilijk')
    tekst.words = "Moeilijkheid: moeilijk"`} height={300} />

</details>
