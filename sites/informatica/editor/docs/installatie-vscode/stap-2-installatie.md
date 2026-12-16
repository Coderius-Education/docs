---
sidebar_position: 2
title: "Stap 2: installatie"
---

# Stap 2: installatie

Dit zijn de stappen voor Windows. Werk je op een Mac of op Linux, klik dan onder de lijst op jouw systeem.

De installatie spreekt de taal van je Windows. In de lijst staan de Engelse knoppen, met de Nederlandse ernaast.

1. Open het gedownloade `.exe`-bestand
2. Accepteer de licentieovereenkomst en klik op **Next** (**Volgende**)
3. Op de pagina **Select Additional Tasks** staan vinkjes. Zet deze drie aan:
   - **Add "Open with Code" action to Windows Explorer file context menu** — rechtsklikken op een bestand en het openen in VS Code
   - **Add "Open with Code" action to Windows Explorer directory context menu** — rechtsklikken op een map en die openen in VS Code
   - **Add to PATH** — VS Code openen vanuit de terminal met het commando `code`. Dit vinkje staat meestal al aan. Laat het aan staan: de Python-tutorial opent je project met `code .`, en zonder dit vinkje bestaat dat commando niet.
4. Klik op **Install** (**Installeren**) en wacht tot de installatie klaar is
5. Klik op **Finish** (**Voltooien**). VS Code opent vanzelf.

<details>
<summary>Op een Mac</summary>

1. Open in Finder je map **Downloads**. Staat daar alleen het `.zip`-bestand, dubbelklik er dan op. Er verschijnt de app **Visual Studio Code** (met het blauwe icoon).
2. Sleep die app naar **Programma's** (**Applications**) in de lijst links in Finder. Laat je hem in Downloads staan, dan werken updates niet goed.
3. Open VS Code vanuit Programma's. De eerste keer vraagt macOS of je een app van internet wilt openen: klik op **Open**.
4. Zet het commando `code` aan, de Mac-versie van het vinkje **Add to PATH**. Druk in VS Code op Cmd+Shift+P, typ `shell command` en kies **Shell Command: Install 'code' command in PATH**. Vraagt macOS om je wachtwoord, typ dan het wachtwoord waarmee je inlogt. De Python-tutorial opent je project straks met `code .`.

Mag je op een computer van school geen wachtwoord geven, dan lukt stap 4 niet. Je opent je project dan met **File** → **Open Folder...**.

</details>

<details>
<summary>Op Linux</summary>

Kies op de downloadpagina het pakket voor jouw distributie: `.deb` voor Ubuntu en Debian, `.rpm` voor Fedora. Dubbelklik op het gedownloade bestand en installeer het via de softwarewinkel van je systeem, of typ in een terminal (Ubuntu):

```bash
sudo apt install ./code_*.deb
```

</details>
