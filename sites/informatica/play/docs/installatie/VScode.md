---
sidebar_position: 3
sidebar_label: 'VS Code'
sidebar_custom_props:
  level: expert
---

# VS Code

## Visual Studio Code installeren

:::caution
**Belangrijk:** Gaaf dat je VS Code wilt gebruiken. Het kan wel uitdagend zijn vanwege de integratie van Python, een werkende virtuele omgeving en de terminal configuratie. Mocht je de installatie van VS code niet zo fijn vinden, dan kun je altijd Thonny proberen.
:::

:::warning[Laptop met een Arm-processor]
Heeft je laptop een Arm-processor, zoals een Snapdragon? Installeer Python dan in stap 3 van Python in VS Code via [python.org](https://www.python.org/downloads/windows/) met de **Windows installer (64-bit)**, niet via de Microsoft Store. Niet elk onderdeel van coderius-play bestaat voor Arm, en met een Arm-versie van Python lukt het installeren van coderius-play niet.
:::

Volg [Python in VS Code](site:editor/python) om VS Code met Python werkend te krijgen. Je hebt stap 1 tot en met 6 nodig: een projectmap, PowerShell, Python, een virtual environment (`.venv`), je project openen in VS Code en een Python-bestand uitvoeren. Stap 7 installeert FastAPI; die sla je over. Op deze pagina installeer je in plaats daarvan coderius-play.

## coderius-play installeren
- Klik bovenaan op `Terminal`
- Klik op `New terminal`

Onderaan Visual Studio Code opent een terminal. Vooraan de regel staat `(.venv)`: zo weet je dat je in de virtual environment van je project werkt.

Kopieer het volgende commando en plak het in de terminal:

```bash
python -m pip install --upgrade coderius-play
```

Op een Mac heet het commando `python3`:

```bash
python3 -m pip install --upgrade coderius-play
```

De installatie is gelukt als de laatste regel begint met `Successfully installed`. Staat er alleen `Requirement already satisfied`, dan had je coderius-play al. Staat er geen `(.venv)` vooraan de regel, of krijg je een andere foutmelding, kijk dan op de pagina [Er gaat iets mis](site:editor/python/problemen) van de editor-cursus.

## Testen of het gelukt is
Kopieer het volgende codefragment naar VS code en voer het uit.
Hoe je een bestand uitvoert, staat in [Een Python-bestand maken en uitvoeren](site:editor/python/stap-6-bestand).

```python
import play

play.new_circle()
```
Als een zwarte bal verschijnt, dan ben je klaar voor [de volgende stap](site:play/docs/vormen/je_eerste_programma).
