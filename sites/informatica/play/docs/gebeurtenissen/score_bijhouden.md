---
sidebar_position: 5
---

# 4.5 Een score bijhouden met `global`

## Een veelgemaakte fout

### Zonder global

<Voorkennis
  items={[
    {site: 'python', to: '/docs/basis/jij-als-variabele', label: 'Jij als variabele'},
    {site: 'python', to: '/docs/functies/09c-scope', label: 'Scope'},
    {site: 'python', to: '/docs/beslissen/05b-if-else', label: 'If en else'},
  ]}
/>

Hoe houd je een score bij in een spel? Als je een variabele, zoals `score`, wilt aanpassen *binnen* een functie, heb je het speciale sleutelwoord `global` nodig.

Draai het programma en druk op de spatiebalk. De score gaat niet omhoog: bij de eerste spatie stopt het programma met een foutmelding.

```python
import play

score = 0
score_tekst = play.new_text(str(score), y=100, font_size=40)

@play.when_key_pressed("space")
def spatie_ingedrukt():
    score = score + 1
    score_tekst.words = str(score)
```

{/* niet-draaien: de les toont hier bewust de UnboundLocalError zonder global */}
<PygbagRunner code={`import play

score = 0
score_tekst = play.new_text(str(score), y=100, font_size=40)

@play.when_key_pressed("space")
def spatie_ingedrukt():
    score = score + 1
    score_tekst.words = str(score)`} height={300} />

### De foutmelding

Druk je in het programma zonder `global` op de spatiebalk, dan zet Python een **traceback** in je console: een rij regels die laat zien waar het misging. Lees hem van onder naar boven. De laatste regel is de melding zelf:

```
UnboundLocalError: cannot access local variable 'score' where it is not associated with a value
```

Daarboven noemt de traceback de regel waar het gebeurde, `score = score + 1` in `spatie_ingedrukt`.

Python denkt dat `score` in de functie (bij score = score + 1) een nieuwe variabele is.
Daardoor kent hij de `score` van buiten de functie (score = 0) niet.
Met `global score` geef je aan dat de score die buiten de functie is gemaakt, binnen de functie gebruikt en aangepast moet worden.

## De oplossing: `global`

### Met global

Met `global score` vertel je Python dat je de variabele van *buiten* de functie wilt gebruiken:

<CodeUitleg>

```python showLineNumbers
import play

score = 0
score_tekst = play.new_text(str(score), y=100, font_size=40)

@play.when_key_pressed("space")
def spatie_ingedrukt():
    global score
    score = score + 1
    score_tekst.words = str(score)
```

<Regel n={3}>De score zelf, buiten elke functie. Dit is de variabele die straks moet blijven bestaan tussen twee toetsaanslagen door.</Regel>
<Regel n={4}>De tekst op het scherm. `str(score)` maakt van het getal 0 de tekst `"0"`, want `new_text` wil tekst.</Regel>
<Regel n={6} tot={7}>Koppelt de functie eronder aan de spatiebalk. Druk je erop, dan roept play `spatie_ingedrukt()` aan.</Regel>
<Regel n={8}>De sleutelregel. Zonder deze regel maakt Python op regel 9 een nieuwe variabele die alleen binnen de functie bestaat; met `global` gebruikt hij de `score` van regel 3.</Regel>
<Regel n={9}>Eén punt erbij.</Regel>
<Regel n={10}>Zet de nieuwe stand op het scherm. De tekst verandert niet vanzelf mee als `score` verandert; dat moet je zelf doen.</Regel>

</CodeUitleg>

### De score telt

Draai het programma met `global` en druk een paar keer op de spatiebalk. De score gaat nu omhoog.

<PygbagRunner code={`import play

score = 0
score_tekst = play.new_text(str(score), y=100, font_size=40)

@play.when_key_pressed("space")
def spatie_ingedrukt():
    global score
    score = score + 1
    score_tekst.words = str(score)`} height={300} />

:::info[Waar kom je dit later weer tegen?]
- In [6.2 Een high score bijhouden](site:play/docs/database/highscore) blijft die score bewaard nadat je het spel afsluit.
- In [9.3 Wanneer ga je naar het volgende level?](site:play/docs/levels/wanneer-volgende) is `global` de manier waarop je level-variabele buiten je functies blijft bestaan.
:::

## Opdracht 4.5.a: Score met twee toetsen

Maak een programma waarbij:
1. De score begint op 0
2. Met spatie gaat de score omhoog
3. Met `r` wordt de score teruggezet naar 0
4. De score wordt op het scherm getoond

<PygbagRunner code={`import play
`} height={300} />

<details>
<summary>Klik hier voor een tip.</summary>

Twee toetsen betekent twee functies, en allebei hebben ze `global score` nodig. Bij `r` hoef je niets op te tellen — daar zet je de score gewoon terug op 0.

</details>

<details>
<summary>Klik hier voor de oplossing.</summary>

```python
import play

score = 0
score_tekst = play.new_text(str(score), y=100, font_size=40)

@play.when_key_pressed("space")
def punt():
    global score
    score = score + 1
    score_tekst.words = str(score)

@play.when_key_pressed("r")
def reset():
    global score
    score = 0
    score_tekst.words = str(score)
```

<PygbagRunner code={`import play

score = 0
score_tekst = play.new_text(str(score), y=100, font_size=40)

@play.when_key_pressed("space")
def punt():
    global score
    score = score + 1
    score_tekst.words = str(score)

@play.when_key_pressed("r")
def reset():
    global score
    score = 0
    score_tekst.words = str(score)`} height={300} />

</details>

## Handige Python-kennis: `if`-statements

Een `if` schreef je al in 4.1, bij `if key == 'up':`. Met een score gebruik je hem om iets te laten gebeuren zodra de score een bepaalde waarde heeft:

```python
if score == 10:
    score_tekst.words = "Je hebt gewonnen."
```

Dit checkt of `score` gelijk is aan `10`. Let op de **dubbele** `==` (vergelijken) in plaats van een enkele `=` (toewijzen).

### Een = in plaats van ==

Een veelgemaakte fout is het gebruik van `=` in plaats van `==`:

{/* niet-compileren: toont bewust de SyntaxError van = versus == */}
```python
# FOUT - dit geeft een foutmelding
if score = 10:

# GOED - dubbele == voor vergelijken
if score == 10:
```

De foutmelding die je krijgt bij een enkele `=` is:
```
SyntaxError: invalid syntax. Maybe you meant '==' or ':=' instead of '='?
```

## Opdracht 4.5.b: Winnen bij 10 punten

Maak een programma waarbij:
1. Een score begint op 0
2. Met spatie gaat de score +1
3. Vanaf 10 punten staat er 'Je hebt gewonnen.' in plaats van de score

<PygbagRunner code={`import play
`} height={300} />

<details>
<summary>Klik hier voor een tip.</summary>

Combineer `global` en een `if` in dezelfde functie. Zet de `if` ná de regel die de score toont: anders schrijft die regel de score weer over je tekst heen. Met `>=` in plaats van `==` blijft de tekst ook staan als je daarna nog op spatie drukt.

</details>

<details>
<summary>Klik hier voor de oplossing.</summary>

```python
import play

score = 0
tekst = play.new_text(words="Score: 0", font_size=40)

@play.when_key_pressed("space")
def punt():
    global score
    score = score + 1
    tekst.words = f"Score: {score}"
    if score >= 10:
        tekst.words = "Je hebt gewonnen."
```

<PygbagRunner code={`import play

score = 0
tekst = play.new_text(words="Score: 0", font_size=40)

@play.when_key_pressed("space")
def punt():
    global score
    score = score + 1
    tekst.words = f"Score: {score}"
    if score >= 10:
        tekst.words = "Je hebt gewonnen."`} height={300} />

</details>
