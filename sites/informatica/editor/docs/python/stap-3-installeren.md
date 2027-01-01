---
sidebar_position: 3
sidebar_label: "Stap 3: Python installeren"
title: "Stap 3: Python installeren"
---

# Stap 3: Python installeren

Windows levert Python niet mee. Je hoeft er geen website voor te zoeken: typ het commando en Windows wijst je zelf de weg.

## Installeren

Je installeert **Python 3.14**, ook als er een nieuwere is: op 3.15 liet FastAPI zich niet installeren.

1. Typ in PowerShell:

```bash
python
```

2. Windows opent de Microsoft Store op de pagina van Python. In de titel moet **Python 3.14** staan. Zo niet, typ dan bovenin de Store `Python 3.14` en kies die. Klik op **Ophalen** en wacht tot de installatie klaar is
3. Sluit het PowerShell-venster. Een venster dat al open stond kent het nieuwe commando nog niet

<details>
<summary>De Microsoft Store doet niets, of is geblokkeerd</summary>

Op een computer van school staat de Store vaak dicht. Dan installeer je Python van de website:

1. Ga naar [python.org/downloads/windows](https://www.python.org/downloads/windows/) en kies de bovenste release die met **Python 3.14** begint, niet die van 3.15. Download daarbij de **Windows installer (64-bit)**
2. Vink tijdens de installatie het vakje **Add Python to PATH** aan. Zonder dat vakje kent PowerShell het commando `python` niet
3. Klik op **Install Now**
4. Sluit PowerShell, open hem opnieuw vanuit je projectmap en controleer met `python --version`

</details>

<details>
<summary>Op een Mac</summary>

Een Mac heeft geen commando `python`. Typ ook geen `python3`: op een Mac zonder Python vraagt dat om de ontwikkelaarstools, met een oudere Python erin. Klik dat venster weg met **Annuleer**.

1. Download op [python.org/downloads/macos](https://www.python.org/downloads/macos/) bij de bovenste release van **Python 3.14** (niet 3.15) de **macOS 64-bit universal2 installer**, en installeer hem
2. Finder opent daarna een map **Python 3.14**. Dubbelklik daarin op **Install Certificates.command**: zonder kan Python geen beveiligde websites openen
3. Open een nieuwe Terminal vanuit je projectmap en controleer met `python3.14 --version`

Tot je project in stap 5 open staat in VS Code, typ je `python3.14` waar `python` staat. Zo krijg je 3.14, ook als er nog een andere Python op je Mac staat.

</details>

<details>
<summary>Op Linux</summary>

Daar opent `python` geen Store, en het commando heet er `python3`. Kijk met `python3.14 --version` of Python 3.14 er al staat. Zo niet, installeer het met de pakketbeheerder van je systeem (op Ubuntu vaak via de PPA deadsnakes) of van [python.org/downloads](https://www.python.org/downloads/). Installeer op Ubuntu en Debian ook het pakket `python3.14-venv`, bijvoorbeeld met `sudo apt install python3.14 python3.14-venv`: zonder dat pakket lukt stap 4 niet. Typ daarna `python3.14` waar in deze tutorial `python` staat, tot je project in stap 5 open staat in VS Code.

</details>

## Controleren

1. Ga in de Verkenner opnieuw naar je projectmap en open PowerShell zoals in [stap 2](site:editor/python/stap-2-powershell)
2. Typ:

```bash
python --version
```

## Wat je nu ziet

Een regel die begint met `Python 3.14`, bijvoorbeeld `Python 3.14.2`. Opent de Microsoft Store opnieuw, dan is de installatie niet afgerond: loop de stappen onder Installeren nog eens na.

Staat er een ander nummer, zoals `Python 3.15.0` of `Python 3.12.4`, dan had je al een Python. Zet eerst 3.14 neer zoals in [Van Python-versie wisselen](site:editor/python/andere-versie), voordat je verdergaat met stap 4.
