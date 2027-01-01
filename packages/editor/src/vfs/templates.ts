import type { ProjectTemplate } from './types';

export const BUILTIN_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'python-basis',
    runnerId: 'python',
    name: 'Python',
    description: 'Een leeg Python-project dat in je browser draait.',
    entry: 'main.py',
    files: {
      'main.py': 'print("Hallo vanuit je eigen project!")\n',
    },
  },
  {
    id: 'web-basis',
    runnerId: 'web',
    name: 'Website',
    description: 'HTML, CSS en JavaScript met een live voorbeeld.',
    entry: 'index.html',
    files: {
      'index.html': `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="UTF-8">
  <title>Mijn website</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <h1>Mijn eerste website</h1>
  <p>Verander deze tekst en kijk wat er gebeurt.</p>
  <button id="knop">Klik op mij</button>
  <p><a href="over.html">Over deze website</a></p>

  <script src="script.js"></script>
</body>
</html>
`,
      'over.html': `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="UTF-8">
  <title>Over deze website</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <h1>Over deze website</h1>
  <p>Een tweede pagina. Links tussen je eigen pagina's werken in het voorbeeld.</p>
  <p><a href="index.html">Terug naar de startpagina</a></p>
</body>
</html>
`,
      'style.css': `body {
  font-family: sans-serif;
  margin: 2rem;
}

h1 {
  color: #2e8555;
}
`,
      'script.js': `const knop = document.getElementById("knop");

knop.addEventListener("click", () => {
  console.log("Er is op de knop geklikt!");
});
`,
    },
  },
  {
    id: 'play-spel',
    runnerId: 'play',
    name: 'Python met play',
    description:
      'Een spel met play. Andere .py-bestanden en plaatjes in je project kun je gebruiken.',
    entry: 'main.py',
    files: {
      'main.py': `import play
from vormen import nieuwe_speler

play.set_backdrop('light blue')

speler = nieuwe_speler('orange')
play.new_text('Gebruik de pijltjes', y=200, font_size=30)


@play.repeat_forever
def beweeg():
    if play.key_is_pressed('right'):
        speler.x += 5
    if play.key_is_pressed('left'):
        speler.x -= 5


play.start_program()
`,
      'vormen.py': `import play


def nieuwe_speler(kleur):
    return play.new_box(color=kleur, width=60, height=60, y=-150)
`,
    },
  },
  {
    id: 'fastapi-api',
    runnerId: 'fastapi',
    name: 'Python met FastAPI',
    description:
      'Een API met FastAPI. Na Uitvoeren stuur je verzoeken naar je endpoints en zie je het antwoord.',
    entry: 'main.py',
    files: {
      'main.py': `from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()

boeken = {
    1: {"titel": "Het achterhuis", "gelezen": True},
    2: {"titel": "Oorlogswinter", "gelezen": False},
}


class Boek(BaseModel):
    titel: str
    gelezen: bool = False


@app.get("/")
async def root():
    return {"bericht": "Hallo vanuit je eigen API"}


@app.get("/boeken")
async def alle_boeken(gelezen: bool | None = None):
    if gelezen is None:
        return boeken
    return {nr: boek for nr, boek in boeken.items() if boek["gelezen"] == gelezen}


@app.get("/boeken/{nummer}")
async def een_boek(nummer: int):
    if nummer not in boeken:
        raise HTTPException(status_code=404, detail="Dat boek staat niet in de lijst")
    return boeken[nummer]


@app.post("/boeken", status_code=201)
async def nieuw_boek(boek: Boek):
    nummer = max(boeken) + 1
    boeken[nummer] = boek.model_dump()
    return {"nummer": nummer, "boek": boeken[nummer]}
`,
    },
  },
  {
    id: 'micropython-blink',
    runnerId: 'micropython',
    name: 'MicroPython',
    description: 'Knipperende LED voor een microcontroller (via USB).',
    entry: 'main.py',
    files: {
      'main.py': `from machine import Pin
import time

led = Pin("LED", Pin.OUT)

while True:
    led.toggle()
    time.sleep(0.5)
`,
    },
  },
];
