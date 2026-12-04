---
sidebar_position: 1
---

# 6.1 Gegevens opslaan en ophalen

Gegevens opslaan op je computer is erg handig bij een spel.
Je kunt bijvoorbeeld de high score opslaan, maar ook de instellingen van de gebruiker. Speelde de gebruiker het spel de laatste keer op *makkelijk* of toch op *normaal*?

## Een database aanmaken

Met `play.new_database()` maak je een nieuwe database aan:

```python
import play

database = play.new_database()
```

<PygbagRunner code={`import play

database = play.new_database()`} height={300} />

Op je computer verschijnt nu het bestand **database.json**, waarin play je gegevens bewaart. In Thonny staat het naast je Python-bestand. In VS Code staat het in de map van waaruit je het programma draait, meestal de map die je in VS Code opende.

**In de speeltuin:** draai je dit hierboven in de browser, dan bestaat `database.json` alleen daar: je vindt het bestand niet op je computer terug en het is weg zodra je de pagina sluit. Op je eigen computer blijft het gewoon staan.

## Gegevens opslaan met set_data

Met `set_data()` sla je gegevens op. Je geeft twee dingen mee:
- Een **sleutel**: de naam waaronder je de gegevens opslaat
- Een **waarde**: de gegevens die je wilt opslaan

```python
import play

database = play.new_database()

database.set_data('punten', 5)
```

<PygbagRunner code={`import play

database = play.new_database()

database.set_data('punten', 5)`} height={300} />

We slaan hier het getal `5` op onder de naam `'punten'`.

## Gegevens ophalen met get_data

Met `get_data()` haal je gegevens weer op:

```python
import play

database = play.new_database()

database.set_data('punten', 5)

mijn_punten = database.get_data('punten')

tekst = play.new_text(words=f"Punten: {mijn_punten}")
```

<PygbagRunner code={`import play

database = play.new_database()

database.set_data('punten', 5)

mijn_punten = database.get_data('punten')

tekst = play.new_text(words=f"Punten: {mijn_punten}")`} height={300} />

## Default waarde

Wat als je een waarde ophaalt die nog niet bestaat? Dan krijg je `None` terug. Maar je kunt ook een **default waarde** meegeven:

```python
mijn_punten = database.get_data('punten', 0)
```

Als `'punten'` nog niet in de database staat, krijg je nu `0` terug in plaats van `None`. Dit is handig bij de eerste keer dat je programma start, wanneer de database nog leeg is.

## Er gaat iets mis

Een veelgemaakte fout is `get_data` aanroepen zonder default waarde wanneer de sleutel nog niet bestaat:

```python
database = play.new_database()

mijn_punten = database.get_data('punten')
tekst = play.new_text(words=f"Punten: {mijn_punten}")
```

Als `'punten'` nog niet in de database staat, is `mijn_punten` gelijk aan `None`. De tekst op het scherm wordt dan `"Punten: None"` — waarschijnlijk niet wat je bedoelde. Gebruik altijd een default waarde als je niet zeker weet of de sleutel al bestaat:

```python
mijn_punten = database.get_data('punten', 0)
```

## Opdracht 6.1.a: Sla je naam op

Maak een programma dat:
1. Een database aanmaakt
2. Je naam opslaat met `set_data('naam', 'jouw naam')`
3. Je naam ophaalt met `get_data('naam')`
4. Je naam op het scherm toont

<PygbagRunner code={`import play
`} height={300} />

<details>
<summary>Klik hier voor een tip.</summary>

De stappen staan al in de opdracht en komen in die volgorde onder elkaar. Denk eraan dat `new_text` tekst wil. Een naam is al tekst; wil je er iets voor zetten, gebruik dan een f-string: `f"Hallo {naam}"`.

</details>

<details>
<summary>Klik hier voor de oplossing.</summary>

```python
import play

database = play.new_database()

database.set_data('naam', 'Anna')

opgeslagen_naam = database.get_data('naam')

tekst = play.new_text(words=f"Hallo {opgeslagen_naam}")
```

<PygbagRunner code={`import play

database = play.new_database()

database.set_data('naam', 'Anna')

opgeslagen_naam = database.get_data('naam')

tekst = play.new_text(words=f"Hallo {opgeslagen_naam}")`} height={300} />

</details>

## Opdracht 6.1.b: Meerdere gegevens opslaan

Je kunt meerdere gegevens opslaan in dezelfde database. Maak een programma dat:
1. Je naam opslaat
2. Je leeftijd opslaat
3. Je favoriete kleur opslaat
4. Alle drie de gegevens ophaalt en op het scherm toont

<PygbagRunner code={`import play
`} height={300} />

<details>
<summary>Klik hier voor een tip.</summary>

Je kunt `set_data()` meerdere keren aanroepen met verschillende sleutels.

</details>

<details>
<summary>Klik hier voor de oplossing.</summary>

```python
import play

database = play.new_database()

database.set_data('naam', 'Anna')
database.set_data('leeftijd', 15)
database.set_data('kleur', 'blauw')

naam = database.get_data('naam')
leeftijd = database.get_data('leeftijd')
kleur = database.get_data('kleur')

play.new_text(words=naam, y=100)
play.new_text(words=f"{leeftijd} jaar", y=0)
play.new_text(words=f"Favoriete kleur: {kleur}", y=-100)
```

<PygbagRunner code={`import play

database = play.new_database()

database.set_data('naam', 'Anna')
database.set_data('leeftijd', 15)
database.set_data('kleur', 'blauw')

naam = database.get_data('naam')
leeftijd = database.get_data('leeftijd')
kleur = database.get_data('kleur')

play.new_text(words=naam, y=100)
play.new_text(words=f"{leeftijd} jaar", y=0)
play.new_text(words=f"Favoriete kleur: {kleur}", y=-100)`} height={300} />

</details>

## Opdracht 6.1.c: Default waarde gebruiken

Maak een programma dat:
1. Een database aanmaakt
2. De waarde van `'level'` ophaalt met een default waarde van `1`
3. Het level op het scherm toont

Draai het programma twee keer. De eerste keer zou je `1` moeten zien (de default waarde). Voeg daarna een `set_data('level', 5)` toe en draai opnieuw. Wat zie je nu?

<PygbagRunner code={`import play
`} height={300} />

<details>
<summary>Klik hier voor een tip.</summary>

De default geef je mee als tweede argument aan `get_data`. Om de tweede keer iets anders te zien moet er tussendoor een `set_data` bij komen. Zet die vóór de regel met `get_data`.

</details>

<details>
<summary>Klik hier voor de oplossing.</summary>

Met alleen `get_data('level', 1)` zie je de eerste keer `Level: 1`, omdat `'level'` nog niet bestaat. Daarna zet je `set_data` vóór de regel met `get_data`:

```python
import play

database = play.new_database()

database.set_data('level', 5)
level = database.get_data('level', 1)

tekst = play.new_text(words=f"Level: {level}")
```

<PygbagRunner code={`import play

database = play.new_database()

database.set_data('level', 5)
level = database.get_data('level', 1)

tekst = play.new_text(words=f"Level: {level}")`} height={300} />

Nu zie je `Level: 5`. Zet je `set_data` ná `get_data`, dan zie je de eerste keer nog `Level: 1`: `get_data` heeft het level dan al opgehaald voordat de 5 is opgeslagen. Pas bij de volgende start staat er `Level: 5`.

</details>
