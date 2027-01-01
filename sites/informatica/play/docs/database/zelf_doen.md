---
sidebar_position: 4
---

# 6.4 Maar kan ik dit niet allemaal zelf?

<Voorkennis
  items={[
    {site: 'python', to: '/docs/data/11a-dictionaries-basis', label: 'Dictionaries'},
    {site: 'python', to: '/docs/modules/09d-modules', label: 'Modules importeren'},
    {site: 'python', to: '/docs/bestanden/14f-json-bestand', label: 'JSON in een bestand'},
  ]}
/>

Zeker. Een database van play is een dictionary die play als JSON in een bestand bewaart, en dat kun je ook zelf. Mocht je [Informatica-ACTIEF](site:play/docs/eerste-keer-python/IA) gebruiken: daar staat een hoofdstuk over dictionaries waarin je ook leert om ze als JSON op te slaan.

:::warning[Online speeltuin]
Dit voorbeeld draait niet in de online speeltuin: je moet het bestand op je eigen computer kunnen openen om te zien wat er verandert. Gebruik Thonny of VS Code, zie [installatie](site:play/docs/installatie).
:::

## Het voorbeeld

### De code

Het programma telt hoe vaak je op spatie drukt, en bewaart die teller in een eigen bestand, `teller.json`. Kopieer het en draai het op je eigen computer.

```python
import play
import os
import json

pad_mijn_db = 'teller.json'

mijn_db = {}
if os.path.exists(pad_mijn_db):
    with open(pad_mijn_db, 'r') as bestand:
        mijn_db = json.load(bestand)

boven = play.new_text(
    "Druk op spatie om de teller te verhogen",
    y=100,
    font_size=40,
)
onder = play.new_text(
    "De teller staat ook in teller.json",
    y=0,
    font_size=40,
)
uitleg = play.new_text(
    "Aantal keer spatie:",
    y=-100,
    font_size=40,
)
teller_tekst = play.new_text(
    str(mijn_db.get('spaties', 0)),
    y=-150,
    font_size=40,
)

@play.when_key_pressed('space')
def update_database():
    # werk je dictionary bij
    mijn_db['spaties'] = mijn_db.get('spaties', 0) + 1
    teller_tekst.words = str(mijn_db['spaties'])

    # schrijf teller.json opnieuw (dit verandert het bestand op je harde schijf)
    with open(pad_mijn_db, 'w') as bestand:
        json.dump(mijn_db, bestand)
```

### Wat de code doet

- Bij de start leest het programma `teller.json`, als dat bestand al bestaat. Zo staat de bewaarde teller meteen op het scherm. De eerste keer is er nog geen bestand, en blijft `mijn_db` een lege dictionary.
- `mijn_db.get('spaties', 0)` werkt zoals `get_data` met een default uit [6.1 Gegevens opslaan en ophalen](site:play/docs/database/basis): staat `'spaties'` nog niet in de dictionary, dan krijg je `0`.
- Bij elke spatie gaat de teller omhoog en schrijft `json.dump` de hele dictionary opnieuw naar het bestand.
- Het programma gebruikt een eigen bestand en niet `database.json`: daarin bewaart de database van play al zijn eigen gegevens uit de vorige lessen.

## Kijken in je bestand

- Voer het voorbeeld uit op je eigen computer.
- Druk een paar keer op spatie.
- Open het bestand `teller.json`. In Thonny staat het in dezelfde map als je Python-bestand. In VS Code staat het in de map van waaruit je het programma draait: meestal de map die je in VS Code hebt geopend.
- Druk nog eens op spatie en open het bestand opnieuw. De teller in het bestand is mee veranderd.
- Sluit het programma en start het opnieuw: de teller begint waar je was gebleven.

:::info[Waar kom je dit later weer tegen?]
In [9.3 Wanneer ga je naar het volgende level?](site:play/docs/levels/wanneer-volgende) gebruik je de database om te onthouden hoe ver een speler kwam.
:::
