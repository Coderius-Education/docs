---
sidebar_position: 0
title: Python in VS Code
---

# Python in VS Code

In zeven stappen zet je Python klaar voor een eigen project: je maakt een map, installeert Python, geeft het project zijn eigen afgesloten omgeving en opent het in VS Code.

## Voorbereiding

VS Code moet al op je computer staan, en tijdens die installatie moet het vakje **Add to PATH** aangevinkt zijn geweest. Zonder dat vakje kent je terminal het commando `code` niet, en dat gebruik je in stap 5. Op een Mac zet je dat commando zelf aan, met **Shell Command: Install 'code' command in PATH**. Zie [Installatie VS Code](site:editor/installatie-vscode).

Werk je op een Mac, dan staat bij elke stap in een uitklapblok wat er anders gaat: je werkt in de Terminal in plaats van PowerShell, en je typt `python3.14` waar `python` staat, tot je project in VS Code open staat.

## De route

1. [Een projectmap aanmaken](site:editor/python/stap-1-projectmap) in de Verkenner
2. [PowerShell openen](site:editor/python/stap-2-powershell) vanuit die map
3. [Python 3.14 installeren](site:editor/python/stap-3-installeren) met `python`
4. [Een virtual environment aanmaken](site:editor/python/stap-4-venv) met `python -m venv .venv`
5. [Je project openen in VS Code](site:editor/python/stap-5-vscode) met `code .`
6. [Een Python-bestand maken en uitvoeren](site:editor/python/stap-6-bestand)
7. [Packages installeren](site:editor/python/stap-7-pip) met `python -m pip install`

De volgorde ligt vast: elke stap gebruikt wat de vorige heeft neergezet. Loopt er iets vast, kijk dan bij [Er gaat iets mis](site:editor/python/problemen). Heb je een andere Python dan 3.14, of wil je je omgeving opnieuw maken, dan staat bij [Van Python-versie wisselen](site:editor/python/andere-versie) hoe je de oude weggooit.

## Aan de slag

Begin met **[Stap 1: een projectmap aanmaken](site:editor/python/stap-1-projectmap)**.
