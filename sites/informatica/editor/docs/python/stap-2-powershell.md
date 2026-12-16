---
sidebar_position: 2
sidebar_label: "Stap 2: PowerShell"
title: "Stap 2: PowerShell openen vanuit je map"
---

# Stap 2: PowerShell openen vanuit je map

**PowerShell** is de terminal van Windows: een venster waarin je commando's typt in plaats van klikt. Het maakt uit vanuit welke map je hem opent, want alles wat je typt gebeurt in díé map. Open hem daarom vanuit je projectmap, niet vanuit het startmenu.

1. Zorg dat je in de Verkenner in je projectmap staat
2. Klik met de rechtermuisknop in het lege deel van het venster
3. Kies **Openen in Terminal**

Op Windows 10 heet die keuze **PowerShell-venster hier openen**, en die verschijnt pas als je de Shift-toets ingedrukt houdt terwijl je rechtsklikt.

<details>
<summary>De keuze staat niet in het menu</summary>

Sommige computers hebben dat menu-item niet, bijvoorbeeld omdat de schoolbeheerder het heeft weggehaald. Dan kan het via de adresbalk:

1. Klik in de adresbalk bovenin de Verkenner, zodat het pad geselecteerd wordt
2. Typ `powershell` over het pad heen en druk op Enter

Het resultaat is hetzelfde: een prompt die op je projectmap staat.

</details>

<details>
<summary>Op een Mac</summary>

Daar heet het de **Terminal**. Klik in Finder met twee vingers op je projectmap (of met Control ingedrukt) en kies **Diensten** → **Nieuwe Terminal bij map**.

Staat die keuze er niet, druk dan op Cmd+spatie, typ `Terminal` en druk op Enter. Typ `cd` en een spatie, sleep je projectmap het venster in en druk op Enter.

De prompt eindigt op de naam van je map en een `%`, bijvoorbeeld `jij@MacBook-Air python-project %`.

</details>

<details>
<summary>Op Linux</summary>

Klik in je bestandsbeheerder met de rechtermuisknop in je projectmap en kies **Open in Terminal**. Staat die keuze er niet, open dan een terminal, typ `cd` en een spatie, sleep de map het venster in en druk op Enter.

</details>

## Wat je nu ziet

Een venster met een prompt die eindigt op het pad van je map, gevolgd door een `>`:

```
PS C:\Users\jij\Documenten\python-project>
```

Staat daar een ander pad, dan heb je PowerShell vanuit de verkeerde map geopend. Sluit het venster en open PowerShell opnieuw, nu vanuit je projectmap in de Verkenner.
